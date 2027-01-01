#!/usr/bin/env node
// Reports what's in a folder, so the skill knows how to go on. Only reads the folder.
//
// Usage: node look-at-folder.mjs <folder>
//   Prints JSON. Each fact has an answer, "yes", "no" or "unknown", and what it's
//   based on. Most facts about GitHub are there only when a repo is connected.
//   "stopReasons" lists what rules the folder or its repo out, whatever its path.
import "../project-files/scripts/require-node-version.mjs";
import { execFileSync, spawnSync } from "node:child_process";
import { lstatSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const PLAN_FILE = "project-setup-plan.md";
const GITHUB_TIME_LIMIT_IN_SECONDS = 20;

const DEPENDENCY_FOLDERS = ["node_modules", "bower_components", "vendor", "venv", ".venv", "__pycache__", "Pods"];
const PROJECT_FILE =
  /^(?:package\.json|deno\.jsonc?|pyproject\.toml|setup\.py|requirements\.txt|Pipfile|go\.mod|Cargo\.toml|Gemfile|composer\.json|pom\.xml|build\.gradle(?:\.kts)?|build\.sbt|Package\.swift|pubspec\.yaml|mix\.exs|CMakeLists\.txt|.+\.(?:csproj|fsproj|vbproj|sln|slnx|pbxproj|cabal|gemspec))$/;
// Such as eslint.config.js: a tool's settings, not code of the application.
const TOOL_SETTINGS_FILE = /\.config\.[cm]?[jt]s$/;
const SOURCE_FILE =
  /\.(?:[cm]?[jt]sx?|vue|svelte|astro|html?|s?css|sass|less|py|ipynb|rb|erb|go|rs|java|kts?|scala|groovy|clj[cs]?|swift|mm?|c|cc|cpp|cxx|h|hpp|cs|fs|vb|php|exs?|erl|hs|elm|ml|dart|lua|r|jl|pl|zig|nim|sql|sh|bash|zsh|fish|ps1|bat)$/i;
const DOCUMENT_FILE = /\.(?:mdx?|markdown|txt|rst|adoc|org|rtf|pdf|docx?|odt|pptx?|xlsx?|png|jpe?g|gif|webp|svg)$/i;
const NAMED_DOCUMENT = /^(?:README|LICEN[CS]E|COPYING|NOTICE|AUTHORS|CONTRIBUTORS|CHANGELOG|CODEOWNERS)(?:[.-][^.]+)?$/i;

const yes = (basis) => ({ answer: "yes", basis });
const no = (basis) => ({ answer: "no", basis });
const unknown = (basis) => ({ answer: "unknown", basis });

const run = (command, args, options) =>
  execFileSync(command, args, { encoding: "utf8", stdio: "pipe", maxBuffer: Infinity, ...options, env: { ...process.env, LC_ALL: "C", ...options?.env } });
const git = (folder, ...args) => run("git", args, { cwd: folder });

const firstLineOf = (text) => text.trim().split("\n")[0];
function explainFailure(command, error) {
  if (error.code === "ENOENT") return `${command} isn't installed`;
  if (error.code === "ETIMEDOUT") return `${command} took too long`;
  return `${command} failed: ${firstLineOf(error.stderr || error.message)}`;
}

/**
 * Whether the plan's checklist, the one under its "Steps" heading, has an unticked
 * step. Other parts of the plan can have checkboxes too.
 * @param text the plan, or null when there's none
 */
export function findUnfinishedSetup(text) {
  if (text === null) return no(`There's no ${PLAN_FILE}`);
  let stepsLevel = 0;
  let openFence = null;
  const steps = [];
  for (const line of text.split(/\r?\n/)) {
    const fence = line.match(/^\s*(`{3,}|~{3,})(.*)$/);
    if (openFence) {
      // A code block can show shorter fences, or ones with a language, as part of its text.
      if (fence?.[1].startsWith(openFence) && !fence[2].trim()) openFence = null;
      continue;
    }
    if (fence) {
      openFence = fence[1];
      continue;
    }
    const heading = line.match(/^(#{1,6})\s+(.*?)\s*$/);
    if (heading) {
      const level = heading[1].length;
      if (/^(?:\d+\.\s+)?steps$/i.test(heading[2])) stepsLevel = level;
      else if (level <= stepsLevel) stepsLevel = 0;
      continue;
    }
    const step = stepsLevel && line.match(/^\s*(?:[-*+]|\d+[.)])\s+\[([ xX])\]\s+(.*)$/);
    if (step) steps.push({ isTicked: step[1] !== " ", title: step[2].trim() });
  }
  if (steps.length === 0) return unknown(`${PLAN_FILE} has no checklist under a "Steps" heading`);
  const unticked = steps.filter(({ isTicked }) => !isTicked);
  if (unticked.length === 0) return no(`Every step in ${PLAN_FILE} is ticked`);
  return yes(`${unticked.length} of ${steps.length} steps in ${PLAN_FILE} aren't ticked, the first being: ${unticked[0].title}`);
}

function readPlan(folder) {
  try {
    return findUnfinishedSetup(readFileSync(path.join(folder, PLAN_FILE), "utf8"));
  } catch (error) {
    return error.code === "ENOENT" ? findUnfinishedSetup(null) : unknown(`${PLAN_FILE} can't be read: ${error.message}`);
  }
}

/** @returns "project", "source", "other" for a file that isn't recognized or a folder that git can't look into, or null for one that isn't code */
function kindOf(file) {
  const name = path.posix.basename(file);
  if (file.split("/").some((part) => part.startsWith("."))) return null;
  if (PROJECT_FILE.test(name)) return "project";
  if (TOOL_SETTINGS_FILE.test(name)) return "other";
  if (SOURCE_FILE.test(name)) return "source"; // before the documents, for names such as authors.py
  return NAMED_DOCUMENT.test(name) || DOCUMENT_FILE.test(name) ? null : "other";
}

const nameExamples = (files) => files.slice(0, 3).join(", ") + (files.length > 3 ? ` and ${files.length - 3} more` : "");

/** @param files paths relative to the folder, where a folder's own path ends with "/" */
export function findApplicationCode(files) {
  const byKind = Object.groupBy(files, (file) => kindOf(file) ?? "notCode");
  const { project, source, other } = byKind;
  if (project && source) return yes(`Project files (${nameExamples(project)}) and source files (${nameExamples(source)})`);
  if (project) return unknown(`Project files (${nameExamples(project)}), but no source files`);
  if (source) return unknown(`Source files (${nameExamples(source)}), but no project file such as package.json`);
  if (other) return unknown(`Files that could belong to an application (${nameExamples(other)})`);
  return no(files.length === 0 ? "The folder has no files, apart from any that are ignored" : `Only documents and settings (${nameExamples(files)})`);
}

/** Every file in the folder, without dependencies and what .gitignore leaves out. */
function listFiles(folder, isRepo) {
  const excludes = DEPENDENCY_FOLDERS.map((name) => `--exclude=${name}/`);
  const list = (...gitOptions) => {
    const args = [...gitOptions, "ls-files", "-z", "--cached", "--others", "--exclude-standard", ...excludes];
    const { status, stdout, stderr, error } = spawnSync("git", args, { cwd: folder, encoding: "utf8", maxBuffer: Infinity, env: { ...process.env, LC_ALL: "C" } });
    if (status !== 0) throw error ?? Object.assign(new Error("git ls-files failed"), { stderr });
    // Git only warns about a folder it can't read, and reports success.
    const unreadable = [...stderr.matchAll(/^warning: could not open directory '(.*?)\/?':/gm)].map(([, name]) => `${name}/`);
    return [...stdout.split("\0").filter(Boolean), ...unreadable];
  };
  let files;
  if (isRepo) {
    files = list();
  } else {
    // An empty repo elsewhere lets git apply the folder's own .gitignore. A repo
    // around the folder can't be used, since it may ignore the whole folder.
    const emptyRepo = mkdtempSync(path.join(tmpdir(), "look-at-folder-"));
    try {
      git(emptyRepo, "init", "--quiet", "--bare");
      files = list(`--git-dir=${emptyRepo}`, `--work-tree=${folder}`);
    } finally {
      rmSync(emptyRepo, { recursive: true, force: true });
    }
  }
  return files.flatMap((file) => {
    if (file.split("/").some((part) => DEPENDENCY_FOLDERS.includes(part))) return [];
    const stats = lstatSync(path.join(folder, file), { throwIfNoEntry: false });
    if (!stats) return []; // deleted, but not yet in a commit
    return [stats.isDirectory() && !file.endsWith("/") ? `${file}/` : file];
  });
}

/** @returns { root, prefix } of the repo that the folder is in, null when there's none, or { problem } */
function findRepoAround(folder) {
  try {
    const [isInWorkTree, prefix] = git(folder, "rev-parse", "--is-inside-work-tree", "--show-prefix").split("\n");
    if (isInWorkTree !== "true") return { problem: "The folder is inside git's own data, or a repo without files" };
    return { prefix, root: git(folder, "rev-parse", "--show-toplevel").replace(/\n$/, "") };
  } catch (error) {
    if (/not a git repository/.test(error.stderr)) return null;
    return { problem: explainFailure("git", error) };
  }
}

function lookAtGit(folder) {
  let repo = findRepoAround(folder);
  // Git passes over a damaged repo as if it weren't there.
  if (repo?.prefix !== "" && !repo?.problem && lstatSync(path.join(folder, ".git"), { throwIfNoEntry: false })) repo = { problem: "The folder has a .git that git can't use" };
  if (repo?.problem) return { isRepo: unknown(repo.problem), hasCommits: unknown(repo.problem), isInsideAnotherRepo: unknown(repo.problem) };
  if (repo === null || repo.prefix !== "") {
    const isRepo = no(repo ? "The folder is only a subfolder of a repo" : "Git finds no repo here");
    return { isRepo, hasCommits: no("The folder isn't a repo"), isInsideAnotherRepo: repo ? yes(`It's inside the repo in ${repo.root}`) : no("Git finds no repo in the folders above") };
  }

  let hasCommits;
  try {
    hasCommits = git(folder, "rev-list", "--max-count=1", "--all") ? yes("Git lists at least one commit") : no("Git lists no commits");
  } catch (error) {
    hasCommits = unknown(explainFailure("git", error));
  }
  const parent = path.dirname(folder);
  const outerRepo = parent === folder ? null : findRepoAround(parent);
  let isInsideAnotherRepo = no("Git finds no repo in the folders above");
  if (outerRepo) isInsideAnotherRepo = outerRepo.problem ? unknown(outerRepo.problem) : yes(`It's inside the repo in ${outerRepo.root}`);
  return { isRepo: yes("The folder is the root of a repo"), hasCommits, isInsideAnotherRepo };
}

/** Without a user name or password, which can be a token. */
const hideLogin = (url) => url.replace(/^([a-z][a-z0-9+.-]*:\/\/)[^/]*@/i, "$1");

/**
 * @param resolveSshHost gives the real host for a name from the user's ssh settings
 * @returns the "owner/name" on github.com that a remote's address points to, or null
 */
export function parseGitHubRepo(url, resolveSshHost = (host) => host) {
  const withScheme = url.match(/^([a-z][a-z0-9+.-]*):\/\/(?:[^/]*@)?([^/:]+)(?::\d+)?\/(.+)$/i);
  const sshShorthand = !withScheme && url.match(/^(?:[^/@]+@)?([^/:]+):(.+)$/);
  if (!withScheme && !sshShorthand) return null;
  const [host, repoPath] = withScheme ? withScheme.slice(2) : sshShorthand.slice(1);
  const usesSsh = !withScheme || /ssh/i.test(withScheme[1]);
  const isGitHub = (name) => /^(?:www\.|ssh\.)?github\.com$/i.test(name);
  if (!isGitHub(host) && !(usesSsh && isGitHub(resolveSshHost(host)))) return null;
  return repoPath.match(/^\/?([^/]+\/[^/]+?)(?:\.git)?\/?$/)?.[1] ?? null;
}

/** `ssh -G` only prints the settings; it doesn't connect. */
function resolveSshHost(host) {
  try {
    return run("ssh", ["-G", "--", host], { timeout: 5000 }).match(/^hostname (.+)$/m)?.[1] ?? host;
  } catch {
    return host;
  }
}

function findGitHubRepo(folder, isRepo) {
  if (isRepo.answer !== "yes") return { isConnected: { answer: isRepo.answer, basis: isRepo.basis } };
  try {
    const remotes = git(folder, "remote").split("\n").filter(Boolean);
    if (remotes.length === 0) return { isConnected: no("The repo has no remote") };
    const remote = remotes.includes("origin") ? "origin" : remotes[0];
    if (remotes.length > 1 && remote !== "origin") return { isConnected: unknown(`The repo has several remotes (${remotes.join(", ")}), and none is named origin`) };
    const url = git(folder, "remote", "get-url", remote).trim();
    const repo = parseGitHubRepo(url, resolveSshHost);
    const basis = `The remote ${remote} is ${hideLogin(url)}`;
    return repo ? { isConnected: yes(basis), repo } : { isConnected: no(`${basis}, which isn't a repo on github.com`), isOnAnotherHost: true };
  } catch (error) {
    return { isConnected: unknown(explainFailure("git", error)) };
  }
}

function findAdminRights(permission) {
  const basis = `GitHub says the user's permission on the repo is ${permission}`;
  if (permission === "ADMIN") return yes(basis);
  if (["MAINTAIN", "WRITE", "TRIAGE", "READ"].includes(permission)) return no(basis);
  return unknown(`GitHub's answer doesn't show a permission that this script knows: ${permission}`);
}

function lookAtGitHub(folder, isRepo) {
  const connection = findGitHubRepo(folder, isRepo);
  if (!connection.repo) return connection;
  let details;
  try {
    const answer = run("gh", ["repo", "view", `https://github.com/${connection.repo}`, "--json", "nameWithOwner,visibility,defaultBranchRef,viewerPermission"], {
      timeout: GITHUB_TIME_LIMIT_IN_SECONDS * 1000,
      env: { GH_PROMPT_DISABLED: "1" },
    });
    details = JSON.parse(answer);
  } catch (error) {
    const problem = unknown(explainFailure("gh repo view", error));
    return { ...connection, isPrivate: problem, defaultBranchIsMain: problem, userIsAdmin: problem };
  }
  const visibility = details.visibility.toLowerCase();
  const defaultBranch = details.defaultBranchRef?.name || null;
  const branchBasis = `GitHub says the default branch is ${defaultBranch}`;
  let defaultBranchIsMain = defaultBranch === "main" ? yes(branchBasis) : no(branchBasis);
  if (!defaultBranch) defaultBranchIsMain = unknown("The repo on GitHub is empty, so it has no default branch yet");
  return {
    ...connection,
    repo: details.nameWithOwner, // the current name, when the repo was renamed
    isPrivate: (visibility === "public" ? no : yes)(`GitHub says the repo is ${visibility}`),
    defaultBranch,
    defaultBranchIsMain,
    userIsAdmin: findAdminRights(details.viewerPermission),
  };
}

/**
 * What rules the folder or its repo out, both for a new project and for a new part.
 * Missing admin rights aren't here, since they only stop a new project.
 * @returns [{ found, why, whatTheUserCanDo }]
 */
export function findStopReasons(git, gitHub) {
  // GitHub's facts can only repeat that git can't use the repo.
  const gitProblem = [git.isRepo, git.hasCommits].find(({ answer }) => answer === "unknown");
  if (gitProblem) return [{ found: gitProblem.basis, why: "Git can't use the folder's repo", whatTheUserCanDo: "Repair it, or start in a new clone" }];
  if (gitHub.isOnAnotherHost) {
    return [
      {
        found: gitHub.isConnected.basis,
        why: "The skill works only with GitHub, where it creates PRs, checks and rules",
        whatTheUserCanDo: "Move the project to a public GitHub repo and point origin to it, or set the project up without this skill",
      },
    ];
  }
  if (gitHub.isPrivate?.answer === "unknown") {
    return [{ found: gitHub.isPrivate.basis, why: "GitHub couldn't be asked about the repo", whatTheUserCanDo: "Check the connection, the repo's address and their access to it, then try again" }];
  }
  const reasons = [];
  if (gitHub.isPrivate?.answer === "yes") {
    reasons.push({
      found: gitHub.isPrivate.basis,
      why: "The skill supports only public repos, since a free GitHub account can't require checks on a private one",
      whatTheUserCanDo: "Make it public in its settings on GitHub. Everyone can then read every file and every old commit, so they must first check these for secrets and anything private",
    });
  }
  if (gitHub.defaultBranchIsMain?.answer === "no") {
    reasons.push({ found: gitHub.defaultBranchIsMain.basis, why: "The skill supports only repos whose default branch is main", whatTheUserCanDo: "Rename the branch in the repo's settings on GitHub" });
  }
  return reasons;
}

export function lookAtFolder(folder) {
  const realFolder = realpathSync(folder);
  const gitFacts = lookAtGit(realFolder);
  let applicationCode;
  try {
    applicationCode = findApplicationCode(listFiles(realFolder, gitFacts.isRepo.answer === "yes"));
  } catch (error) {
    applicationCode = unknown(`The files can't be listed: ${explainFailure("git", error)}`);
  }
  const gitHub = lookAtGitHub(realFolder, gitFacts.isRepo);
  return { folder: realFolder, unfinishedSetup: readPlan(realFolder), stopReasons: findStopReasons(gitFacts, gitHub), applicationCode, git: gitFacts, gitHub };
}

function main() {
  const folders = process.argv.slice(2);
  if (folders.length !== 1 || !statSync(folders[0], { throwIfNoEntry: false })?.isDirectory()) throw new Error("name one existing folder");
  console.log(JSON.stringify(lookAtFolder(folders[0]), null, 2));
}

if (import.meta.main) {
  try {
    main();
  } catch (error) {
    console.error(`look-at-folder: ${error.message}`);
    process.exitCode = 1;
  }
}
