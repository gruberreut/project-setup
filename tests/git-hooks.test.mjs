// The hooks' own logic, with a fake Gitleaks. tests/check-sample-project.mjs runs
// them with the real one.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

const PROJECT_FILES = path.join(import.meta.dirname, "../skill/project-files");
const GIT_ENV = {
  ...process.env,
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_SYSTEM: "/dev/null",
  ...{ GIT_AUTHOR_NAME: "Test", GIT_AUTHOR_EMAIL: "test@example.com", GIT_COMMITTER_NAME: "Test", GIT_COMMITTER_EMAIL: "test@example.com" },
};
const TASK = "tasks/feature/p1-1-feature-cart.md";
const TASK_TEXT = "# 1. Cart\n\n- [ ] Add the cart\n- [ ] Empty the cart\n- [ ] Show the cart's total\n";

const addExecutable = (file, body) => writeFileSync(file, `#!/bin/sh\n${body}\n`, { mode: 0o755 });

/** A new repo with the hooks turned on. */
function createRepo(t) {
  const root = mkdtempSync(path.join(tmpdir(), "git-hooks-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const repo = path.join(root, "repo");
  mkdirSync(repo);
  const run = (command, args, env = GIT_ENV) => {
    const { status, stdout, stderr } = spawnSync(command, args, { cwd: repo, env, encoding: "utf8" });
    return { status, output: `${stdout}${stderr}` };
  };
  const git = (...args) => {
    const { status, output } = run("git", args);
    assert.equal(status, 0, `git ${args.join(" ")}: ${output}`);
    return output;
  };
  const write = (file, text) => {
    mkdirSync(path.join(repo, path.dirname(file)), { recursive: true });
    writeFileSync(path.join(repo, file), text);
  };
  git("init", "--quiet", "-b", "main");
  cpSync(path.join(PROJECT_FILES, "dot-githooks"), path.join(repo, ".githooks"), { recursive: true });
  git("config", "core.hooksPath", ".githooks");
  return { root, repo, run, git, write };
}

/** A repo whose main is on a remote, with a function that commits without the commit hook. */
function createRepoWithRemote(t) {
  const { root, ...project } = createRepo(t);
  const { git, write } = project;
  const commit = (message = "Change") => {
    git("add", "--all");
    git("commit", "--quiet", "--no-verify", "--allow-empty", "-m", message);
  };
  write(TASK, TASK_TEXT);
  write("tasks/README.md", "# Tasks\n");
  commit("Start");
  git("init", "--quiet", "--bare", path.join(root, "remote"));
  git("remote", "add", "origin", path.join(root, "remote"));
  git("push", "--quiet", "--no-verify", "origin", "main");
  const push = (...refs) => project.run("git", ["push", "origin", ...refs]);
  return { ...project, commit, push };
}

const assertBlocked = ({ status, output }, reason) => {
  assert.notEqual(status, 0, output);
  assert.match(output, reason);
};
const assertPasses = ({ status, output }) => assert.equal(status, 0, output);
const NO_TASK_UPDATE = /change no task file/;

test("push: main is blocked, whatever the local branch is called", (t) => {
  const { git, commit, push } = createRepoWithRemote(t);
  git("switch", "--quiet", "-c", "feat/cart");
  commit("Tasks: none — a test");
  assertBlocked(push("HEAD:main"), /only through a PR/);
});

test("push: the name on the remote must be <type>/<short-description>", (t) => {
  const { git, commit, push } = createRepoWithRemote(t);
  git("switch", "--quiet", "-c", "local");
  commit("Tasks: none — a test");
  for (const name of ["cart", "feature/cart", "feat/Cart", "feat/add_cart", "feat/cart-", "feat/cart/total"]) {
    assertBlocked(push(`HEAD:refs/heads/${name}`), /isn't named <type>\/<short-description>/);
  }
  for (const name of ["feat/cart", "fix/2-carts"]) assertPasses(push(`HEAD:refs/heads/${name}`));
});

test("push: needs a changed task file, and the tasks README isn't one", (t) => {
  const { git, commit, push, write } = createRepoWithRemote(t);
  git("switch", "--quiet", "-c", "feat/cart");
  write("tasks/README.md", "# Tasks\n\nMore.\n");
  commit();
  assertBlocked(push("feat/cart"), NO_TASK_UPDATE);
  write(TASK, TASK_TEXT.replace("[ ]", "[x]"));
  commit();
  assertPasses(push("feat/cart"));
});

test("push: archiving a task counts only when the file was edited too", (t) => {
  const { git, commit, push, repo, write } = createRepoWithRemote(t);
  git("switch", "--quiet", "-c", "feat/cart");
  const archived = "tasks/done/1-feature-cart.md";
  mkdirSync(path.join(repo, "tasks/done"));
  renameSync(path.join(repo, TASK), path.join(repo, archived));
  commit();
  assertBlocked(push("feat/cart"), NO_TASK_UPDATE);
  write(archived, TASK_TEXT.replace("[ ]", "[x]"));
  commit();
  assertPasses(push("feat/cart"));
});

test("push: a commit can say there's nothing to track, with a reason", (t) => {
  const { git, commit, push } = createRepoWithRemote(t);
  const pushWithMessage = (message) => {
    git("switch", "--quiet", "-C", "docs/cart", "main");
    commit(message);
    return push("--force", "docs/cart");
  };
  for (const line of ["Tasks: none", "Tasks: none —", "Tasks: none --", "Tasks: none — <reason>", "See Tasks: none — a typo"]) {
    assertBlocked(pushWithMessage(`Fix a typo\n\n${line}`), NO_TASK_UPDATE);
  }
  for (const line of ["Tasks: none — only a typo", "Tasks: none - only a typo"]) assertPasses(pushWithMessage(`Fix a typo\n\n${line}\n\nMore text`));
});

test("push: judges the branches being pushed, not the current one", (t) => {
  const { git, commit, push } = createRepoWithRemote(t);
  git("switch", "--quiet", "-c", "feat/no-task");
  commit();
  git("switch", "--quiet", "-c", "feat/tracked", "main");
  commit("Tasks: none — a test");
  assertPasses(push("feat/tracked"));
  assertBlocked(push("feat/no-task"), /commits on "feat\/no-task"/);

  git("branch", "bad-name");
  const several = push("feat/no-task", "bad-name");
  assertBlocked(several, /commits on "feat\/no-task"/);
  assertBlocked(several, /branch "bad-name"/);
});

test("push: ignores tags and deleted branches", (t) => {
  const { git, commit, push } = createRepoWithRemote(t);
  git("switch", "--quiet", "-c", "old-name");
  commit();
  git("tag", "v1");
  assertPasses(push("v1"));
  git("push", "--quiet", "--no-verify", "origin", "old-name");
  assertPasses(push("--delete", "old-name"));
});

test("push: without an origin/main, checks only the name", (t) => {
  const { git, commit, push } = createRepoWithRemote(t);
  git("switch", "--quiet", "-c", "feat/cart");
  commit();
  git("update-ref", "-d", "refs/remotes/origin/main");
  assertPasses(push("feat/cart"));
  assertBlocked(push("HEAD:refs/heads/cart"), /isn't named/);
});

/**
 * Commits everything in a new repo with two parts, where only the given Gitleaks is installed.
 * @param options the shell code of each script; null leaves Gitleaks out
 */
function commitWith(t, { gitleaks = "exit 0", checkProcess = "exit 0", shopCheck = "exit 0", changedFile = "apps/shop/a.txt" }) {
  const { root, git, run, write, repo } = createRepo(t);
  cpSync(path.join(PROJECT_FILES, "scripts"), path.join(repo, "scripts"), { recursive: true });
  const parts = ["shop", "orders"].map((name) => ({ name, folder: `apps/${name}` }));
  write("scripts/process-settings.json", JSON.stringify({ bugTaskNumber: 0, parts }));
  for (const { folder } of parts) mkdirSync(path.join(repo, folder), { recursive: true });
  addExecutable(path.join(repo, "scripts/check-process.sh"), `echo ran check-process; ${checkProcess}`);
  addExecutable(path.join(repo, "apps/shop/check-fast.sh"), `echo ran shop; ${shopCheck}`);
  addExecutable(path.join(repo, "apps/orders/check-fast.sh"), "echo ran orders");
  git("add", "--all");
  git("commit", "--quiet", "--no-verify", "-m", "Start");
  write(changedFile, "changed\n");
  git("add", "--all");

  // Wrappers, since the folder that has git or Node may also have a real Gitleaks.
  const tools = path.join(root, "tools");
  mkdirSync(tools);
  for (const tool of ["bash", "dirname", "git"]) {
    addExecutable(path.join(tools, tool), `exec "${execFileSync("sh", ["-c", `command -v ${tool}`], { encoding: "utf8" }).trim()}" "$@"`);
  }
  addExecutable(path.join(tools, "node"), `exec "${process.execPath}" "$@"`);
  if (gitleaks !== null) addExecutable(path.join(tools, "gitleaks"), gitleaks);
  return run("git", ["commit", "-m", "Change"], { ...GIT_ENV, PATH: tools });
}

test("commit: runs the process checks and the changed part's fast checks", (t) => {
  const result = commitWith(t, {});
  assertPasses(result);
  assert.match(result.output, /ran check-process\nran shop\n/);
  assert.doesNotMatch(result.output, /ran orders/);
});

test("commit: blocked without Gitleaks, with how to install it", (t) => {
  assertBlocked(commitWith(t, { gitleaks: null }), /Gitleaks isn't installed[^]*brew install gitleaks/);
});

test("commit: a finding stops the commit before the other checks", (t) => {
  const result = commitWith(t, { gitleaks: "exit 1" });
  assertBlocked(result, /found a secret/);
  assert.doesNotMatch(result.output, /ran check-process/);
});

test("commit: reports every check that failed, not only the first", (t) => {
  assertBlocked(commitWith(t, { checkProcess: "exit 1", shopCheck: "exit 1" }), /Commit blocked[^]* {2}scripts\/check-process\.sh\n {2}apps\/shop\/check-fast\.sh/);
});

test("commit: blocked when the settings file can't be read", (t) => {
  assertBlocked(commitWith(t, { changedFile: "scripts/process-settings.json" }), /can't be read as JSON[^]*Commit blocked/);
});
