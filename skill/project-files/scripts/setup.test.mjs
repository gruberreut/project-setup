import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

const GITLEAKS = "exit 0";
const GITLEAKS_WITHOUT_GIT_COMMAND = "exit 1";
const OLD_NODE = "echo 'Node 1 is too old' >&2; exit 1";
/** Keeps the developer's own git settings out of the test. */
const NO_GIT_SETTINGS = { GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" };

const addExecutable = (file, body) => writeFileSync(file, `#!/bin/sh\n${body}\n`, { mode: 0o755 });

/**
 * A new repo with the script in it, where only the named tools are installed.
 * @param tools the shell code of each fake tool; null leaves the tool out
 * @param tools.gitVersion what git says its version is, instead of the real one
 */
function createClone(t, { node = `exec "${process.execPath}" "$@"`, gitleaks = GITLEAKS, gitVersion } = {}) {
  const root = mkdtempSync(path.join(tmpdir(), "setup-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const repo = path.join(root, "repo");
  const tools = path.join(root, "tools");
  mkdirSync(path.join(repo, "scripts"), { recursive: true });
  mkdirSync(tools);
  for (const file of ["setup.sh", "require-node-version.mjs"]) copyFileSync(path.join(import.meta.dirname, file), path.join(repo, "scripts", file));
  for (const tool of ["bash", "dirname", "find", "git"]) {
    addExecutable(path.join(tools, tool), `exec "${execFileSync("sh", ["-c", `command -v ${tool}`], { encoding: "utf8" }).trim()}" "$@"`);
  }
  if (gitVersion) {
    renameSync(path.join(tools, "git"), path.join(tools, "real-git"));
    addExecutable(path.join(tools, "git"), `[ "$1" = --version ] && echo "git version ${gitVersion}" && exit\nexec real-git "$@"`);
  }
  if (node !== null) addExecutable(path.join(tools, "node"), node);
  if (gitleaks !== null) addExecutable(path.join(tools, "gitleaks"), gitleaks);

  mkdirSync(path.join(repo, ".githooks"));
  for (const hook of ["pre-commit", "pre-push"]) addExecutable(path.join(repo, ".githooks", hook), "exit 0");

  const env = { ...process.env, ...NO_GIT_SETTINGS };
  const git = (...args) => spawnSync("git", args, { cwd: repo, env, encoding: "utf8" }).stdout.trim();
  git("init", "--quiet");
  return {
    repo,
    git,
    hooksPath: () => git("config", "--get", "core.hooksPath"),
    setUp: () => spawnSync("bash", ["scripts/setup.sh"], { cwd: repo, env: { ...env, PATH: tools }, encoding: "utf8" }),
  };
}

test("turns the hooks on, and can run again", (t) => {
  const { setUp, hooksPath } = createClone(t);
  for (const run of [setUp(), setUp()]) {
    assert.deepEqual([run.status, run.stdout, run.stderr], [0, "The git hooks are on.\n", ""]);
    assert.equal(hooksPath(), ".githooks");
  }
});

test("lists every missing tool at once, and leaves the hooks off", (t) => {
  const { setUp, hooksPath } = createClone(t, { node: null, gitleaks: null });
  const { status, stderr } = setUp();
  assert.equal(status, 1);
  assert.match(stderr, /Node isn't installed/);
  assert.match(stderr, /Gitleaks isn't installed.*brew install gitleaks/);
  assert.equal(hooksPath(), "");
});

test("doesn't say the hooks are off when only a tool is missing", (t) => {
  const { setUp, git, hooksPath } = createClone(t, { gitleaks: null });
  git("config", "core.hooksPath", ".githooks");
  const { status, stderr } = setUp();
  assert.equal(status, 1);
  assert.match(stderr, /Gitleaks isn't installed/);
  assert.doesNotMatch(stderr, /weren't turned on|are off/);
  assert.equal(hooksPath(), ".githooks");
});

test("refuses a Node or a Gitleaks that's too old", (t) => {
  const { setUp, hooksPath } = createClone(t, { node: OLD_NODE, gitleaks: GITLEAKS_WITHOUT_GIT_COMMAND });
  const { status, stderr } = setUp();
  assert.equal(status, 1);
  assert.match(stderr, /Node 1 is too old/);
  assert.match(stderr, /Gitleaks is too old/);
  assert.equal(hooksPath(), "");
});

test("refuses a Git that's too old for the secret scan, along with everything else", (t) => {
  for (const gitVersion of ["2.40.1", "1.99.0"]) {
    const { setUp, hooksPath } = createClone(t, { gitVersion, gitleaks: null });
    const { status, stderr } = setUp();
    assert.equal(status, 1);
    assert.match(stderr, new RegExp(`Git is too old \\(git version ${gitVersion}\\).*2\\.41`));
    assert.match(stderr, /Gitleaks isn't installed/);
    assert.equal(hooksPath(), "");
  }
});

test("accepts the oldest Git it supports, and a newer major version", (t) => {
  for (const gitVersion of ["2.41.0", "2.50.1 (Apple Git-155)", "3.0.0"]) {
    assert.deepEqual([createClone(t, { gitVersion }).setUp().status, gitVersion], [0, gitVersion]);
  }
});

test("stops when git uses another hooks folder", (t) => {
  const { setUp, git, hooksPath } = createClone(t);
  git("config", "core.hooksPath", ".husky/_");
  const { status, stderr } = setUp();
  assert.equal(status, 1);
  assert.match(stderr, /another hooks folder.*\.husky\/_/);
  assert.equal(hooksPath(), ".husky/_");
});

test("stops when git's own hooks folder has a hook in use, not for samples", (t) => {
  const { setUp, repo, hooksPath } = createClone(t);
  const hooksFolder = path.join(repo, ".git/hooks");
  mkdirSync(hooksFolder, { recursive: true });
  addExecutable(path.join(hooksFolder, "pre-commit.sample"), "exit 0");
  addExecutable(path.join(hooksFolder, "post-merge"), "exit 0");
  const { status, stderr } = setUp();
  assert.equal(status, 1);
  assert.match(stderr, /other hooks[^]*post-merge/);
  assert.doesNotMatch(stderr, /sample/);
  assert.equal(hooksPath(), "");

  rmSync(path.join(hooksFolder, "post-merge"));
  assert.equal(setUp().status, 0);
});

test("stops when a hook is missing or isn't executable, since git would skip it", (t) => {
  const { setUp, repo, hooksPath } = createClone(t);
  const hook = path.join(repo, ".githooks/pre-push");
  for (const breakHook of [() => chmodSync(hook, 0o644), () => rmSync(hook)]) {
    breakHook();
    const { status, stderr } = setUp();
    assert.equal(status, 1);
    assert.match(stderr, /pre-push is missing or isn't executable/);
    assert.equal(hooksPath(), "");
  }
});

test("stops in a subfolder of another git repo", (t) => {
  const { setUp, repo, hooksPath } = createClone(t);
  rmSync(path.join(repo, ".git"), { recursive: true });
  execFileSync("git", ["init", "--quiet", path.dirname(repo)]);
  const { status, stderr } = setUp();
  assert.equal(status, 1);
  assert.match(stderr, /inside another git repo/);
  assert.equal(hooksPath(), "");
});

test("stops outside a git repo", (t) => {
  const { setUp, repo } = createClone(t);
  rmSync(path.join(repo, ".git"), { recursive: true });
  const { status, stderr } = setUp();
  assert.equal(status, 1);
  assert.match(stderr, /isn't a git repo/);
});
