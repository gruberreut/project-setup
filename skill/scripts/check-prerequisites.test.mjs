import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

const TIME_LIMIT = "TIME_LIMIT_IN_SECONDS=20";
const GH_HELPER = "!/opt/homebrew/bin/gh auth git-credential";
/** Keeps the developer's own tokens and git identity out of the test. */
const { GH_TOKEN, GITHUB_TOKEN, GH_HOST, GIT_AUTHOR_NAME, GIT_AUTHOR_EMAIL, GIT_COMMITTER_NAME, GIT_COMMITTER_EMAIL, EMAIL, ...ownEnv } = process.env;

const addExecutable = (file, body) => writeFileSync(file, `#!/bin/sh\n${body}\n`, { mode: 0o755 });
/** @param scopes null when GitHub doesn't name them */
const loggedIn = (scopes) =>
  `printf 'HTTP/2.0 200 OK\\r\\nAccess-Control-Expose-Headers: ETag, X-OAuth-Scopes, workflow\\r\\n${scopes === null ? "" : `X-Oauth-Scopes: ${scopes}\\r\\n`}\\r\\n'`;
const failWith = (status, message) => `echo '${message}' >&2; exit ${status}`;

/**
 * Runs the check where only the named tools are installed; null leaves a tool out.
 * @param machine.api what \`gh api\` does
 * @param machine.settings the user's git settings
 */
function check(t, { system = "Linux", brew = null, gitVersion = "2.41.0", node = `exec "${process.execPath}" "$@"`, gitleaks = "exit 0", gh = true, ...rest } = {}) {
  const { api = loggedIn("gist, repo, workflow"), protocol = "https", settings = {}, env = {}, timeLimit = 20 } = rest;
  const root = mkdtempSync(path.join(tmpdir(), "check-prerequisites-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const tools = path.join(root, "tools");
  const calls = path.join(root, "gh-calls");
  mkdirSync(tools);
  for (const file of ["scripts/check-prerequisites.sh", "scripts/run-with-time-limit.sh", "project-files/scripts/require-node-version.mjs"]) {
    mkdirSync(path.join(root, path.dirname(file)), { recursive: true });
    copyFileSync(path.join(import.meta.dirname, "..", file), path.join(root, file));
  }
  const script = path.join(root, "scripts/check-prerequisites.sh");
  const text = readFileSync(script, "utf8");
  assert.ok(text.includes(TIME_LIMIT));
  writeFileSync(script, text.replace(TIME_LIMIT, `TIME_LIMIT_IN_SECONDS=${timeLimit}`));

  const pathOf = (tool) => execFileSync("sh", ["-c", `command -v ${tool}`], { encoding: "utf8" }).trim();
  for (const tool of ["bash", "dirname", "sleep"]) addExecutable(path.join(tools, tool), `exec "${pathOf(tool)}" "$@"`);
  addExecutable(path.join(tools, "uname"), `echo ${system}`);
  if (gitVersion !== null) addExecutable(path.join(tools, "git"), `[ "$1" = --version ] && echo "git version ${gitVersion}" && exit\nexec "${pathOf("git")}" "$@"`);
  if (node !== null) addExecutable(path.join(tools, "node"), node);
  if (gitleaks !== null) addExecutable(path.join(tools, "gitleaks"), gitleaks);
  if (gh) addExecutable(path.join(tools, "gh"), `echo "$*" >>"${calls}"\ncase "$1" in\nconfig) echo ${protocol} ;;\napi) ${api} ;;\n*) exit 9 ;;\nesac`);
  if (brew !== null) addExecutable(path.join(tools, "brew"), brew);

  const gitSettings = path.join(root, "gitconfig");
  writeFileSync(gitSettings, "");
  const allSettings = { "user.name": "Test", "user.email": "test@example.com", ...settings };
  for (const [name, values] of Object.entries(allSettings)) {
    for (const value of [values].flat()) if (value !== null) execFileSync("git", ["config", "--file", gitSettings, "--add", name, value]);
  }
  const { status, stdout, stderr } = spawnSync("bash", ["scripts/check-prerequisites.sh"], {
    cwd: root,
    env: { ...ownEnv, GIT_CONFIG_GLOBAL: gitSettings, GIT_CONFIG_SYSTEM: "/dev/null", ...env, PATH: tools },
    encoding: "utf8",
    timeout: 30_000,
  });
  assert.equal(stderr, "");
  return { status, stdout, problems: stdout.match(/^- .+$/gm) ?? [], fixes: stdout.match(/(?<=^  Fix: ).+$/gm) ?? [], ghCalls: () => readFileSync(calls, "utf8") };
}

const PUSHES_WITH_GH_LOGIN = { "credential.helper": "osxkeychain", "credential.https://github.com.helper": ["", GH_HELPER] };

test("passes on macOS and Linux when everything is there", (t) => {
  for (const system of ["Darwin", "Linux"]) {
    const { status, stdout } = check(t, { system, settings: PUSHES_WITH_GH_LOGIN });
    assert.deepEqual([status, stdout], [0, "Everything the setup needs is installed and logged in.\n"]);
  }
});

test("works whatever CDPATH is", (t) => {
  assert.equal(check(t, { env: { CDPATH: "." } }).status, 0);
});

test("lists everything missing at once, with the official pages when there's no Homebrew", (t) => {
  const { status, problems, fixes } = check(t, { gitVersion: null, node: null, gitleaks: null, gh: false });
  assert.equal(status, 1);
  assert.equal(problems.length, 4);
  ["Git isn't", "Node isn't", "Gitleaks isn't", "The GitHub CLI isn't"].forEach((start, index) => assert.ok(problems[index].startsWith(`- ${start} installed`), problems[index]));
  assert.ok(fixes.every((fix) => fix.startsWith("https://")), fixes.join("\n"));
});

test("names Homebrew's commands when it's installed, without running them", (t) => {
  const { fixes } = check(t, { system: "Darwin", brew: "echo brew ran >&2", gitVersion: null, node: null, gitleaks: null, gh: false });
  assert.deepEqual(fixes, ["brew install git", "brew install node", "brew install gitleaks", "brew install gh, then gh auth login"]);
});

test("refuses versions that are too old", (t) => {
  const { status, problems } = check(t, { gitVersion: "2.40.4", node: `[ "$1" = --version ] && echo v10.0.0 && exit; echo 'SyntaxError' >&2; exit 1`, gitleaks: "exit 1" });
  assert.equal(status, 1);
  assert.equal(problems.length, 3);
  assert.match(problems[0], /Git is too old \(git version 2\.40\.4\).*2\.41/);
  assert.match(problems[1], /Node v10\.0\.0 can't run/);
  assert.match(problems[2], /Gitleaks is too old.*8\.19/);
  assert.match(check(t, { node: "echo 'Node 1 is too old' >&2; exit 1" }).problems[0], /^- Node 1 is too old/);
  assert.equal(check(t, { gitVersion: "3.0.0" }).status, 0);
});

test("treats a git that only fails as not installed, like the one on a new Mac", (t) => {
  const { problems } = check(t, { gitVersion: `x" >/dev/null; exit 1; "` });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /Git isn't installed/);
});

test("needs git to have a name and an email address", (t) => {
  const { status, fixes } = check(t, { settings: { "user.name": null, "user.email": "" } });
  assert.equal(status, 1);
  assert.deepEqual(fixes, ['git config --global user.name "Your Name"', 'git config --global user.email "you@example.com"']);
});

test("accepts a name and an email address from the environment, for both author and committer", (t) => {
  const settings = { "user.name": null, "user.email": null };
  const author = { GIT_AUTHOR_NAME: "Test", GIT_AUTHOR_EMAIL: "test@example.com" };
  const committer = { GIT_COMMITTER_NAME: "Test", GIT_COMMITTER_EMAIL: "test@example.com" };
  assert.equal(check(t, { settings, env: { ...author, ...committer } }).status, 0);
  assert.equal(check(t, { settings, env: author }).fixes.length, 2);
});

test("refuses any other system, and checks nothing else", (t) => {
  const { status, problems } = check(t, { system: "MINGW64_NT-10.0", node: null });
  assert.equal(status, 1);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /MINGW64_NT-10\.0.*WSL/);
});

test("tells a missing login, a refused one, an error and no connection apart", (t) => {
  const problemWith = (options) => {
    const { status, problems, fixes } = check(t, options);
    assert.deepEqual([status, problems.length], [1, 1]);
    return `${problems[0]} | ${fixes[0]}`;
  };
  assert.match(problemWith({ api: failWith(4, "To get started with GitHub CLI, please run:  gh auth login") }), /isn't logged in.*\| gh auth login$/);
  const refused = failWith(1, "gh: Bad credentials (HTTP 401)");
  assert.match(problemWith({ api: refused }), /no longer accepts.*\| gh auth login$/);
  assert.match(problemWith({ api: refused, env: { GH_TOKEN: "x" } }), /no longer accepts.*\| replace the token in GH_TOKEN/);
  assert.match(problemWith({ api: failWith(1, "gh: Server Error (HTTP 502)") }), /answered with an error \(HTTP 502\)/);
  assert.match(problemWith({ api: failWith(1, 'Get "https://api.github.com/user": dial tcp: no such host') }), /Couldn't reach GitHub/);
  assert.match(problemWith({ api: "sleep 25", timeLimit: 0 }), /Couldn't reach GitHub/);
});

test("needs the workflow permission only when git pushes over HTTPS with the GitHub CLI's login", (t) => {
  const api = loggedIn("gist, repo");
  const { status, problems, fixes } = check(t, { api, settings: PUSHES_WITH_GH_LOGIN });
  assert.equal(status, 1);
  assert.match(problems[0], /doesn't have the `workflow` permission/);
  assert.deepEqual(fixes, ["gh auth refresh --hostname github.com --scopes workflow"]);
  assert.match(check(t, { api, settings: PUSHES_WITH_GH_LOGIN, env: { GITHUB_TOKEN: "x" } }).fixes[0], /token in GITHUB_TOKEN/);
  assert.equal(check(t, { api: loggedIn(""), settings: PUSHES_WITH_GH_LOGIN }).status, 1);

  assert.equal(check(t, { api, protocol: "ssh", settings: PUSHES_WITH_GH_LOGIN }).status, 0);
  assert.equal(check(t, { api, settings: { "credential.helper": "osxkeychain" } }).status, 0);
  assert.equal(check(t, { api, settings: { "credential.https://example.com.helper": GH_HELPER } }).status, 0);
});

test("says so when the permissions can't be known, and goes on", (t) => {
  const { status, stdout, problems } = check(t, { api: loggedIn(null), settings: PUSHES_WITH_GH_LOGIN });
  assert.deepEqual([status, problems], [0, []]);
  assert.match(stdout, /Note: Couldn't check whether.*may change CI files/);
});

test("asks only about github.com, and never for the token or the user's details", (t) => {
  const { ghCalls } = check(t, { settings: PUSHES_WITH_GH_LOGIN });
  assert.equal(ghCalls(), "api --hostname github.com --include --silent user\nconfig get git_protocol --host github.com\n");
});
