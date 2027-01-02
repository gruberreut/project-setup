import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

const OUR_CHECK = { context: "all-checks-passed", integration_id: 15368 };
const SETTINGS = { allow_squash_merge: true, allow_merge_commit: false, allow_rebase_merge: false, delete_branch_on_merge: true };
const pullRequest = (parameters) => ({
  type: "pull_request",
  parameters: {
    required_approving_review_count: 0,
    dismiss_stale_reviews_on_push: false,
    required_reviewers: [],
    require_code_owner_review: false,
    require_last_push_approval: false,
    required_review_thread_resolution: false,
    require_extra_approval_for_unattributed_changes: false,
    allowed_merge_methods: ["squash"],
    ...parameters,
  },
});
const requireChecks = (...checks) => ({ type: "required_status_checks", parameters: { strict_required_status_checks_policy: false, do_not_enforce_on_create: false, required_status_checks: checks } });
const createRuleset = (details) => ({
  id: 12,
  name: "Protect main",
  target: "branch",
  source_type: "Repository",
  source: "someone/app",
  enforcement: "active",
  conditions: { ref_name: { include: ["~DEFAULT_BRANCH"], exclude: [] } },
  rules: [{ type: "deletion" }, { type: "non_fast_forward" }, pullRequest(), requireChecks(OUR_CHECK)],
  bypass_actors: [],
  current_user_can_bypass: "never",
  ...details,
});

/**
 * Runs the script with a fake GitHub that remembers what's written to it.
 * @param repo.others rulesets that don't apply to main
 * @param repo.protection the older kind of rule, "hidden" for a user who isn't an admin, or null
 * @returns the output, what was written, and the rulesets afterwards
 */
function check(t, { rulesets = [], protection = null, isAdmin = true, settings = SETTINGS, failOn = null, isEnabled = false, others = [] }, ...args) {
  const folder = mkdtempSync(path.join(tmpdir(), "check-main-rules-test-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const dataFile = path.join(folder, "data.json");
  writeFileSync(dataFile, JSON.stringify({ rulesets, others, protection, failOn, isEnabled, repo: { ...settings, permissions: { admin: isAdmin } }, writes: [] }));
  const fake = `#!${process.execPath}
const fs = require("node:fs");
const file = ${JSON.stringify(dataFile)};
const data = JSON.parse(fs.readFileSync(file, "utf8"));
const [api, , method, address] = process.argv.slice(2);
const reply = (value) => { console.log(JSON.stringify(value)); process.exit(0); };
const fail = (text) => { console.error("gh: " + text); process.exit(1); };
if (api !== "api" || !address.startsWith("repos/someone/app")) fail("unexpected: " + process.argv.slice(2).join(" "));
const resource = address.slice("repos/someone/app".length).split("?")[0];
if (data.failOn === method + " " + resource) fail("Server Error (HTTP 502)");
const id = Number(resource.split("/")[2]);
if (method !== "GET") {
  const body = JSON.parse(fs.readFileSync(0, "utf8"));
  data.writes.push({ method, resource, body });
  if (method === "PATCH") Object.assign(data.repo, body);
  if (method === "POST") data.rulesets.push({ id: 99, source_type: "Repository", current_user_can_bypass: "never", ...body });
  if (method === "PUT") Object.assign(data.rulesets.find((ruleset) => ruleset.id === id), body);
  fs.writeFileSync(file, JSON.stringify(data));
  reply({});
}
if (resource === "") reply(data.repo);
if (resource === "/rules/branches/main") reply(data.rulesets.flatMap((ruleset) => ruleset.rules.map((rule) => ({ ...rule, ruleset_id: ruleset.id }))));
if (resource === "/rulesets") reply([...data.rulesets, ...data.others].map(({ rules, ...ruleset }) => ruleset));
if (resource.startsWith("/rulesets/")) reply(data.rulesets.find((ruleset) => ruleset.id === id));
if (resource === "/branches/main") reply({ protection: { enabled: data.isEnabled, required_status_checks: { contexts: [], checks: [] } } });
if (resource === "/branches/main/protection") data.protection === null ? fail("Branch not protected (HTTP 404)") : data.protection === "hidden" ? fail("Not Found (HTTP 404)") : reply(data.protection);
fail("unexpected: " + resource);
`;
  writeFileSync(path.join(folder, "gh"), fake, { mode: 0o755 });
  const { status, stdout, stderr } = spawnSync(process.execPath, [path.join(import.meta.dirname, "check-main-rules.mjs"), "--repo", "someone/app", ...args], {
    env: { ...process.env, PATH: `${folder}${path.delimiter}${process.env.PATH}` },
    encoding: "utf8",
  });
  const after = JSON.parse(readFileSync(dataFile, "utf8"));
  return { status, stdout, stderr, writes: after.writes, rulesets: after.rulesets };
}

test("accepts the rules that it creates, and changes nothing then", (t) => {
  for (const args of [[], ["--new-project"], ["--apply"], ["--new-project", "--apply"]]) {
    const { status, stdout, writes } = check(t, { rulesets: [createRuleset()] }, ...args);
    assert.equal(status, 0, stdout);
    assert.match(stdout, /Result: the rules are right\n$/);
    assert.deepEqual(writes, []);
  }
});

test("only says what's missing, unless it's told to apply it", (t) => {
  const { status, stdout, writes } = check(t, { settings: { ...SETTINGS, allow_merge_commit: true } }, "--new-project");
  assert.equal(status, 1);
  assert.match(stdout, /allow_merge_commit is true, not false/);
  assert.match(stdout, /Nothing requires a PR/);
  assert.match(stdout, /Nothing requires all-checks-passed/);
  assert.match(stdout, /--apply would create the ruleset/);
  assert.deepEqual(writes, []);
});

test("sets up a new project in one run, and checks the result", (t) => {
  const { status, stdout, writes, rulesets } = check(t, { settings: { ...SETTINGS, allow_merge_commit: true } }, "--new-project", "--apply");
  assert.equal(status, 0, stdout);
  assert.deepEqual(writes.map(({ method, resource }) => `${method} ${resource}`), ["PATCH ", "POST /rulesets"]);
  assert.deepEqual(writes[0].body, SETTINGS);
  assert.deepEqual(rulesets[0].rules.map(({ type }) => type), ["deletion", "non_fast_forward", "pull_request", "required_status_checks"]);
  assert.match(stdout, /After the change:[^]*Result: the rules are right\n$/);
});

test("leaves the repo's settings alone for a new part", (t) => {
  const { writes } = check(t, { settings: { ...SETTINGS, allow_merge_commit: true } }, "--apply");
  assert.deepEqual(writes.map(({ method }) => method), ["POST"]);
});

test("completes an existing ruleset only when it's named, and keeps the rest of it", (t) => {
  const old = createRuleset({
    name: "Ours",
    conditions: { ref_name: { include: ["~DEFAULT_BRANCH", "refs/heads/release"], exclude: [] } },
    rules: [{ type: "required_linear_history" }, pullRequest({ allowed_merge_methods: ["rebase"] }), { ...requireChecks({ context: "build" }, OUR_CHECK), parameters: { ...requireChecks({ context: "build" }, OUR_CHECK).parameters, strict_required_status_checks_policy: true } }],
  });
  const look = check(t, { rulesets: [old] });
  assert.equal(look.status, 1);
  assert.match(look.stdout, /for .*refs\/heads\/release/);
  assert.match(look.stdout, /not only all-checks-passed: build \(from any app\), all-checks-passed/);
  const { id, source_type: _source, source: _name, current_user_can_bypass: _bypass, ...oldBody } = old;
  assert.deepEqual(JSON.parse(look.stdout.match(/with PUT: (.*)/)[1]), JSON.parse(JSON.stringify(oldBody)));

  const unnamed = check(t, { rulesets: [old] }, "--apply");
  assert.deepEqual([unnamed.status, unnamed.writes], [1, []]);
  assert.match(unnamed.stderr, /--change <id>/);

  const { status, stdout, writes } = check(t, { rulesets: [old] }, "--apply", "--change", String(id));
  assert.equal(status, 0, stdout);
  const wanted = structuredClone(oldBody);
  wanted.rules[2].parameters.required_status_checks = [OUR_CHECK];
  wanted.rules.push({ type: "deletion" }, { type: "non_fast_forward" });
  assert.deepEqual(writes, [{ method: "PUT", resource: "/rulesets/12", body: wanted }]);
});

test("adds the check to a ruleset that requires none", (t) => {
  for (const rules of [[pullRequest()], [pullRequest(), requireChecks()]]) {
    const { status, rulesets } = check(t, { rulesets: [createRuleset({ rules })] }, "--apply", "--change", "12");
    assert.equal(status, 0);
    assert.deepEqual(rulesets[0].rules.find(({ type }) => type === "required_status_checks").parameters.required_status_checks, [OUR_CHECK]);
  }
});

test("leaves approvals, other rules, and who can bypass them to the user", (t) => {
  const everyone = [{ actor_id: 5, actor_type: "RepositoryRole", bypass_mode: "always" }];
  const rules = [pullRequest({ required_approving_review_count: 1 }), requireChecks(OUR_CHECK), { type: "required_signatures" }];
  const { status, stdout, writes } = check(t, { rulesets: [createRuleset({ rules, bypass_actors: everyone })] }, "--apply", "--change", "12");
  assert.deepEqual([status, writes], [1, []]);
  assert.match(stdout, /To restore ruleset 12 as it is now.*"required_approving_review_count":1/);
  assert.match(stdout, /required_approving_review_count is 1/);
  assert.match(stdout, /required_signatures, which can block a merge/);
  assert.match(stdout, /Ruleset 12: .*RepositoryRole/);

  const bypassOnly = check(t, { rulesets: [createRuleset({ bypass_actors: everyone })] });
  assert.equal(bypassOnly.status, 1);
  assert.match(bypassOnly.stdout, /right, apart from who can bypass them\n$/);
});

test("expects more of a new project than of one that gets a part", (t) => {
  const own = { rulesets: [createRuleset({ rules: [pullRequest({ allowed_merge_methods: ["rebase"] }), requireChecks({ context: "all-checks-passed" })] })] };
  assert.equal(check(t, own).status, 0);
  const { status, stdout } = check(t, own, "--new-project");
  assert.equal(status, 1);
  assert.match(stdout, /Nothing stops deleting main/);
  assert.match(stdout, /allowed_merge_methods is \["rebase"\]/);
  assert.match(stdout, /from any app, not only from GitHub Actions/);
});

test("never changes a ruleset that isn't the repo's own", (t) => {
  const organization = createRuleset({ source_type: "Organization", source: "someone", rules: [pullRequest(), requireChecks({ context: "audit" }, OUR_CHECK)] });
  const { status, stdout, writes } = check(t, { rulesets: [organization] }, "--apply");
  assert.deepEqual([status, writes], [1, []]);
  assert.match(stdout, /isn't the repo's own, and requires these checks.*audit/);
  const named = check(t, { rulesets: [organization] }, "--new-project", "--apply", "--change", "12");
  assert.deepEqual([named.status, named.writes], [1, []]);
});

test("counts branch protection, and leaves it alone", (t) => {
  const protection = {
    url: "https://example.com",
    required_status_checks: { strict: false, contexts: ["all-checks-passed"], checks: [{ context: "all-checks-passed", app_id: 15368 }] },
    required_pull_request_reviews: { required_approving_review_count: 0, require_code_owner_reviews: false, require_last_push_approval: false },
    enforce_admins: { enabled: true },
  };
  assert.equal(check(t, { protection }).status, 0);
  const strict = { ...protection, required_status_checks: { contexts: ["old"] }, required_pull_request_reviews: { required_approving_review_count: 1 }, enforce_admins: { enabled: false } };
  const { status, stdout, writes } = check(t, { protection: strict, rulesets: [createRuleset()] }, "--new-project", "--apply");
  assert.deepEqual([status, writes], [1, []]);
  assert.match(stdout, /not only all-checks-passed: old/);
  assert.match(stdout, /requires an approval/);
  assert.match(stdout, /Branch protection: every admin/);
  assert.doesNotMatch(stdout, /example\.com/);
});

test("stops before a change that GitHub would refuse, or that would leave no way to merge", (t) => {
  const disabled = { others: [createRuleset({ enforcement: "disabled" })], settings: { ...SETTINGS, allow_merge_commit: true } };
  const noSquash = { settings: { ...SETTINGS, allow_squash_merge: false } };
  for (const [state, args, reason] of [[disabled, ["--new-project"], /already has a ruleset "Protect main", 12, which is disabled/], [noSquash, [], /doesn't allow squash merges/]]) {
    assert.match(check(t, state, ...args).stdout, reason);
    const { status, stderr, writes } = check(t, state, ...args, "--apply");
    assert.deepEqual([status, writes], [1, []]);
    assert.match(stderr, reason);
  }
  assert.match(check(t, disabled).stdout, /Ruleset 12 "Protect main" is disabled, so it protects nothing/);
  assert.equal(check(t, noSquash, "--new-project", "--apply").status, 0);
});

test("says what GitHub hides from a user who isn't an admin", (t) => {
  const { bypass_actors: _, ...visible } = createRuleset();
  const state = { isAdmin: false, protection: "hidden", rulesets: [visible] };
  const { status, stdout } = check(t, state);
  assert.equal(status, 1);
  assert.match(stdout, /GitHub shows this only to those who can change/);
  assert.match(stdout, /right, apart from who can bypass them\n$/);
  assert.match(check(t, { ...state, isEnabled: true }).stdout, /GitHub shows only an admin what it requires[^]*aren't right yet\n$/);
  const applied = check(t, { ...state, rulesets: [] }, "--apply");
  assert.deepEqual([applied.status, applied.writes], [1, []]);
  assert.match(applied.stderr, /only an admin.*Nothing was changed/);
});

test("never takes a failed request for an answer", (t) => {
  for (const failOn of ["GET ", "GET /rules/branches/main", "GET /rulesets", "GET /rulesets/12", "GET /branches/main/protection"]) {
    const { status, stdout, writes } = check(t, { rulesets: [createRuleset()], failOn }, "--apply");
    assert.deepEqual([status, stdout, writes], [1, "", []]);
  }
  const halfway = check(t, { settings: { ...SETTINGS, allow_merge_commit: true }, failOn: "POST /rulesets" }, "--new-project", "--apply");
  assert.equal(halfway.status, 1);
  assert.match(halfway.stderr, /HTTP 502[^]*Some of it may have been changed/);
});

test("refuses options that don't make sense", (t) => {
  assert.match(check(t, {}, "--change", "12").stderr, /only with --apply/);
  assert.match(check(t, {}, "--repo", "app").stderr, /--repo <owner>\/<name>/);
});
