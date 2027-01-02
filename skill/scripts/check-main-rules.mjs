#!/usr/bin/env node
// Compares what protects `main` on GitHub with what the process needs. Changes nothing
// without --apply, and then only adds a ruleset or completes the one that's named.
//
// Usage: node check-main-rules.mjs --repo <owner>/<name> [--new-project] [--apply [--change <ruleset id>]]
//   --new-project  expect everything that a new project gets, with the repo's settings.
//                  Without it, a PR and exactly the check `all-checks-passed` are enough.
//   --apply        do what's listed under "To change", then check again
//   --change       the ruleset that --apply may change. Without it, --apply only creates one.
// What's listed under "For the user to decide" is never changed.
// Exit 0: the rules are right. Exit 1: they aren't, or that couldn't be found out.
import "../project-files/scripts/require-node-version.mjs";
import { isDeepStrictEqual, parseArgs } from "node:util";
import { callGitHub, parseRepo } from "./run-gh.mjs";

const CHECK = "all-checks-passed";
const GITHUB_ACTIONS = 15368; // so that nothing else can report the check as passed

const REPO_SETTINGS = { allow_squash_merge: true, allow_merge_commit: false, allow_rebase_merge: false, delete_branch_on_merge: true };
const RULESET = {
  name: "Protect main",
  target: "branch",
  enforcement: "active",
  bypass_actors: [],
  conditions: { ref_name: { include: ["~DEFAULT_BRANCH"], exclude: [] } },
  rules: [
    { type: "deletion" },
    { type: "non_fast_forward" },
    {
      type: "pull_request",
      parameters: {
        required_approving_review_count: 0, // authors can't approve their own PR
        dismiss_stale_reviews_on_push: false,
        require_code_owner_review: false,
        require_last_push_approval: false,
        required_review_thread_resolution: false,
        require_extra_approval_for_unattributed_changes: false,
        allowed_merge_methods: ["squash"],
      },
    },
    {
      type: "required_status_checks",
      parameters: { strict_required_status_checks_policy: false, required_status_checks: [{ context: CHECK, integration_id: GITHUB_ACTIONS }] },
    },
  ],
};
// Each of these can ask for an approval, which nobody can give on their own PR.
// require_extra_approval_for_unattributed_changes can't: it only raises a count above 0.
const NO_APPROVALS = { required_approving_review_count: 0, require_code_owner_review: false, require_last_push_approval: false, required_reviewers: [] };
const NEVER_BLOCKS_A_PR = ["creation", "required_linear_history", "repository_create", "repository_delete", "repository_transfer", "repository_visibility"];

const isRight = ({ context, integration_id: app }) => context === CHECK && (app ?? GITHUB_ACTIONS) === GITHUB_ACTIONS;
const nameCheck = ({ context, integration_id: app }) => (app === GITHUB_ACTIONS ? context : `${context} (from ${app ? `app ${app}` : "any app"})`);
const nameChecks = (checks) => checks.map(nameCheck).join(", ") || "none";
const isCheckRule = ({ type }) => type === "required_status_checks";
const checksOf = (rules) => rules.filter(isCheckRule).flatMap(({ parameters }) => parameters.required_status_checks);
const isOfTheRepo = ({ source_type: source }) => source === "Repository";
const bodyOf = ({ name, target, enforcement, bypass_actors, conditions, rules }) => ({ name, target, enforcement, bypass_actors, conditions, rules });

/**
 * The older kind of rule, which applies together with rulesets.
 * @returns null when there's none. With isPartlyHidden, GitHub shows only its checks.
 */
function readBranchProtection(repo) {
  try {
    return callGitHub(`repos/${repo}/branches/main/protection`);
  } catch (error) {
    if (/Branch not protected/.test(error.message)) return null;
    // What a user who isn't an admin gets, whether or not there's such a rule.
    if (!/Not Found \(HTTP 404\)/.test(error.message)) throw error;
  }
  const { protection } = callGitHub(`repos/${repo}/branches/main`);
  if (typeof protection?.enabled !== "boolean") throw new Error("GitHub doesn't say whether main has branch protection");
  return protection.enabled ? { ...protection, isPartlyHidden: true } : null;
}

function readState(repo) {
  const settings = callGitHub(`repos/${repo}`);
  const active = callGitHub(`repos/${repo}/rules/branches/main?per_page=100`);
  const ids = [...new Set(active.map(({ ruleset_id: id }) => id))];
  const others = callGitHub(`repos/${repo}/rulesets?per_page=100`).filter((ruleset) => isOfTheRepo(ruleset) && !ids.includes(ruleset.id));
  return { settings, rulesets: ids.map((id) => callGitHub(`repos/${repo}/rulesets/${id}`)), others, branchProtection: readBranchProtection(repo) };
}

function readOlderChecks(branchProtection) {
  const { checks = [], contexts = [] } = branchProtection?.required_status_checks ?? {};
  const named = checks.map(({ context, app_id: app }) => ({ context, integration_id: app }));
  return [...named, ...contexts.filter((context) => !checks.some((check) => check.context === context)).map((context) => ({ context }))];
}

/** What --apply changes, as text. */
function findChanges({ settings, rulesets, branchProtection }, isNewProject) {
  const rules = rulesets.flatMap((ruleset) => ruleset.rules);
  const has = (type) => rules.some((rule) => rule.type === type);
  const changes = [];
  if (isNewProject) {
    for (const [name, value] of Object.entries(REPO_SETTINGS)) if (settings[name] !== value) changes.push(`The repo's setting ${name} is ${settings[name]}, not ${value}`);
    if (!has("deletion")) changes.push("Nothing stops deleting main");
    if (!has("non_fast_forward")) changes.push("Nothing stops a force push to main");
  }
  const olderKindMayNeedPr = !isNewProject && (branchProtection?.required_pull_request_reviews || branchProtection?.isPartlyHidden);
  if (!has("pull_request") && !olderKindMayNeedPr) changes.push("Nothing requires a PR");
  if (![...checksOf(rules), ...(isNewProject ? [] : readOlderChecks(branchProtection))].some(isRight)) changes.push(`Nothing requires ${CHECK}`);
  for (const ruleset of rulesets.filter(isOfTheRepo)) {
    const checks = checksOf(ruleset.rules);
    if (!checks.every(isRight)) changes.push(`Ruleset ${ruleset.id} requires these checks, not only ${CHECK}: ${nameChecks(checks)}`);
  }
  return changes;
}

const isOn = (value) => (Array.isArray(value) ? value.length > 0 : Boolean(value));
const listDifferent = (actual, wanted) =>
  Object.entries(wanted)
    .filter(([name, value]) => actual[name] !== undefined && !isDeepStrictEqual(actual[name], value))
    .map(([name]) => `${name} is ${JSON.stringify(actual[name])}`);

/** What could block a merge or differs in another way, and that --apply leaves alone, as text. */
function findDecisions({ rulesets, branchProtection }, isNewProject) {
  const decisions = [];
  for (const ruleset of rulesets) {
    const name = `Ruleset ${ruleset.id}`;
    const checks = checksOf(ruleset.rules);
    if (!isOfTheRepo(ruleset) && !checks.every(isRight)) decisions.push(`${name} isn't the repo's own, and requires these checks, not only ${CHECK}: ${nameChecks(checks)}`);
    if (isNewProject && checks.some((check) => isRight(check) && !check.integration_id)) decisions.push(`${name} accepts ${CHECK} from any app, not only from GitHub Actions`);
    for (const { type, parameters = {} } of ruleset.rules) {
      const wanted = RULESET.rules.find((rule) => rule.type === type);
      if (!wanted && !NEVER_BLOCKS_A_PR.includes(type)) decisions.push(`${name} has the rule ${type}, which can block a merge: ${JSON.stringify(parameters)}`);
      const { required_status_checks: _, ...wantedParameters } = { ...(isNewProject && wanted?.parameters), ...(type === "pull_request" && NO_APPROVALS) };
      for (const difference of listDifferent(parameters, wantedParameters)) decisions.push(`${name}, ${type}: ${difference}`);
    }
  }
  if (!branchProtection) return decisions;
  const name = "The older kind, branch protection,";
  if (branchProtection.isPartlyHidden) decisions.push(`${name} applies too. GitHub shows only an admin what it requires besides checks, such as a PR or an approval`);
  const checks = readOlderChecks(branchProtection);
  if (!checks.every(isRight)) decisions.push(`${name} requires these checks, not only ${CHECK}: ${nameChecks(checks)}`);
  const { required_approving_review_count: count, require_code_owner_reviews: owners, require_last_push_approval: lastPush } = branchProtection.required_pull_request_reviews ?? {};
  if (count || owners || lastPush) decisions.push(`${name} requires an approval: ${JSON.stringify({ count, owners, lastPush })}`);
  for (const rule of ["required_signatures", "lock_branch"]) if (branchProtection[rule]?.enabled) decisions.push(`${name} has ${rule}, which can block a merge`);
  if (branchProtection.restrictions) decisions.push(`${name} limits who can push to main, which can block a merge`);
  return decisions;
}

function findBypasses({ rulesets, branchProtection }) {
  const bypasses = [];
  for (const { id, bypass_actors: actors, current_user_can_bypass: currentUser } of rulesets) {
    if (!actors) bypasses.push(`Ruleset ${id}: GitHub shows this only to those who can change the ruleset`);
    else if (actors.length > 0) bypasses.push(`Ruleset ${id}: ${JSON.stringify(actors)}`);
    if (currentUser && currentUser !== "never") bypasses.push(`Ruleset ${id}: this user can, ${currentUser}`);
  }
  if (branchProtection?.enforce_admins?.enabled === false) bypasses.push("Branch protection: every admin");
  const allowed = Object.entries(branchProtection?.required_pull_request_reviews?.bypass_pull_request_allowances ?? {}).filter(([, actors]) => isOn(actors));
  if (allowed.length > 0) bypasses.push(`Branch protection, without a PR: ${allowed.map(([kind, actors]) => `${actors.length} ${kind}`).join(", ")}`);
  return bypasses;
}

/** @returns { body, steps }: the whole ruleset with the wanted checks and the rules that no ruleset has, and what that changes */
export function completeRuleset(ruleset, rulesets) {
  const body = structuredClone(bodyOf(ruleset));
  const steps = [];
  const rules = rulesets.flatMap((each) => each.rules);
  const wantedCheckRule = RULESET.rules.find(isCheckRule);
  const checks = checksOf(body.rules);
  const ownCheckRule = body.rules.find(isCheckRule);
  const isCheckMissing = !checksOf(rules).some(isRight);
  if (ownCheckRule && (isCheckMissing || !checks.every(isRight))) {
    ownCheckRule.parameters.required_status_checks = wantedCheckRule.parameters.required_status_checks;
    steps.push(`requires only ${CHECK}. Before: ${nameChecks(checks)}`);
  }
  const added = RULESET.rules.filter((rule) => (isCheckRule(rule) ? isCheckMissing && !ownCheckRule : !rules.some(({ type }) => type === rule.type)));
  if (added.length > 0) steps.push(`gets the missing rules ${added.map(({ type }) => type).join(", ")}`);
  body.rules.push(...added);
  return { body, steps };
}

function printState(repo, state, isNewProject) {
  const { rulesets, branchProtection } = state;
  console.log(`What protects main of ${repo}:`);
  for (const ruleset of rulesets) {
    const { include = [], exclude = [] } = ruleset.conditions?.ref_name ?? {};
    const branches = exclude.length === 0 && include.every((name) => ["~DEFAULT_BRANCH", "refs/heads/main"].includes(name)) ? "" : `, for ${JSON.stringify(ruleset.conditions)}`;
    console.log(`  Ruleset ${ruleset.id} "${ruleset.name}"${isOfTheRepo(ruleset) ? "" : ` of ${ruleset.source_type} ${ruleset.source}`}${branches}: ${ruleset.rules.map((rule) => (isCheckRule(rule) ? `${rule.type} (${nameChecks(checksOf([rule]))})` : rule.type)).join(", ")}`);
  }
  if (branchProtection) console.log(`  The older kind, branch protection: ${JSON.stringify(branchProtection, (key, value) => (/(?:^|_)url$/.test(key) ? undefined : value))}`);
  if (rulesets.length === 0 && !branchProtection) console.log("  nothing");
  for (const { id, name, enforcement } of state.others.filter((ruleset) => ruleset.enforcement !== "active")) console.log(`  Ruleset ${id} "${name}" is ${enforcement}, so it protects nothing`);

  const changes = findChanges(state, isNewProject);
  const decisions = findDecisions(state, isNewProject);
  const bypasses = findBypasses(state);
  for (const [title, lines] of [["To change", changes], ["For the user to decide", decisions], ["Who can bypass the rules, which is the user's choice", bypasses]]) {
    if (lines.length > 0) console.log(`${title}:\n${lines.map((line) => `  - ${line}`).join("\n")}`);
  }
  const isAllRight = changes.length + decisions.length + bypasses.length === 0;
  if (!isAllRight) for (const ruleset of rulesets.filter(isOfTheRepo)) console.log(`To restore ruleset ${ruleset.id} as it is now, send this to rulesets/${ruleset.id} with PUT: ${JSON.stringify(bodyOf(ruleset))}`);
  if (changes.length + decisions.length > 0) console.log("Result: the rules aren't right yet");
  else console.log(bypasses.length > 0 ? "Result: the rules are right, apart from who can bypass them" : "Result: the rules are right");
  return { changes, isRight: isAllRight };
}

const needsRuleset = (state, isNewProject) => findChanges({ ...state, settings: REPO_SETTINGS }, isNewProject).length > 0;

/** Why --apply can't add its ruleset or rules, or null. */
function findObstacle({ settings, rulesets, others }, isNewProject) {
  const sameName = others.find(({ name }) => name === RULESET.name);
  if (!rulesets.some(isOfTheRepo) && sameName) return `the repo already has a ruleset "${RULESET.name}", ${sameName.id}, which is ${sameName.enforcement} and doesn't protect main. Ask the user what to do with it`;
  const addsSquashing = !rulesets.some(({ rules }) => rules.some(({ type }) => type === "pull_request"));
  // Together, they would leave no way to merge.
  if (!isNewProject && addsSquashing && settings.allow_squash_merge === false) return "the repo doesn't allow squash merges, the only kind that the new rule allows. Ask the user whether to allow them in the repo's settings first";
  return null;
}

/** Says what --apply would do. */
function printNextStep(state, isNewProject) {
  if (!needsRuleset(state, isNewProject)) return console.log("--apply would change only the repo's settings");
  const obstacle = findObstacle(state, isNewProject);
  if (obstacle) return console.log(`--apply would refuse: ${obstacle}`);
  const own = state.rulesets.filter(isOfTheRepo);
  if (own.length === 0) console.log(`--apply would create the ruleset "${RULESET.name}": a PR without approvals, merged by squashing, with ${CHECK}. No force pushes, no deleting, and nobody can bypass it`);
  for (const ruleset of own) {
    const { steps } = completeRuleset(ruleset, state.rulesets);
    if (steps.length > 0) console.log(`--apply --change ${ruleset.id}: the ruleset ${steps.join(", and ")}`);
  }
}

function apply(repo, state, isNewProject, idToChange) {
  if (!state.settings.permissions?.admin) throw new Error("only an admin of the repo can change its rules. Nothing was changed");
  const own = state.rulesets.filter(isOfTheRepo);
  const ruleset = own.find(({ id }) => String(id) === idToChange);
  if (idToChange && !ruleset) throw new Error(`the repo has no ruleset ${idToChange} of its own for main. Nothing was changed`);
  const isRulesetNeeded = needsRuleset(state, isNewProject);
  if (isRulesetNeeded && own.length > 0 && !ruleset) throw new Error("a ruleset already protects main. Name the one to change with --change <id>. Nothing was changed");
  const obstacle = isRulesetNeeded && findObstacle(state, isNewProject);
  if (obstacle) throw new Error(`${obstacle}. Nothing was changed`);
  if (isRulesetNeeded && ruleset && !ruleset.bypass_actors) throw new Error("GitHub doesn't show who can bypass the ruleset, so changing it could lose that. Nothing was changed");

  if (isNewProject && !isDeepStrictEqual({ ...state.settings, ...REPO_SETTINGS }, state.settings)) callGitHub(`repos/${repo}`, { method: "PATCH", body: REPO_SETTINGS });
  if (!isRulesetNeeded) return;
  if (ruleset) callGitHub(`repos/${repo}/rulesets/${ruleset.id}`, { method: "PUT", body: completeRuleset(ruleset, state.rulesets).body });
  else callGitHub(`repos/${repo}/rulesets`, { method: "POST", body: RULESET });
}

function main() {
  const { values } = parseArgs({ options: { repo: { type: "string" }, "new-project": { type: "boolean", default: false }, apply: { type: "boolean", default: false }, change: { type: "string" } } });
  const repo = parseRepo(values.repo);
  const isNewProject = values["new-project"];
  if (values.change !== undefined && !values.apply) throw new Error("--change works only with --apply");

  const state = readState(repo);
  const before = printState(repo, state, isNewProject);
  let { isRight: areRulesRight } = before;
  if (before.changes.length > 0) {
    if (!values.apply) printNextStep(state, isNewProject);
    else {
      try {
        apply(repo, state, isNewProject, values.change);
      } catch (error) {
        if (/Nothing was changed$/.test(error.message)) throw error;
        throw new Error(`${error.message}\nSome of it may have been changed: look again without --apply`, { cause: error });
      }
      console.log("\nAfter the change:");
      areRulesRight = printState(repo, readState(repo), isNewProject).isRight;
    }
  }
  if (!areRulesRight) process.exitCode = 1;
}

if (import.meta.main) {
  try {
    main();
  } catch (error) {
    console.error(`check-main-rules: ${error.message}`);
    process.exitCode = 1;
  }
}
