import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

const PROJECT_FILES = path.join(import.meta.dirname, "../skill/project-files");
const HOOK = ".claude/hooks/notice-git-hooks-are-off.mjs";
/** Keeps the developer's own git settings out of the test. */
const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" };

function createProject(t) {
  const root = mkdtempSync(path.join(tmpdir(), "notice-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const project = path.join(root, "project");
  cpSync(path.join(PROJECT_FILES, "dot-claude/hooks"), path.join(project, ".claude/hooks"), { recursive: true });
  cpSync(path.join(PROJECT_FILES, "scripts/require-node-version.mjs"), path.join(project, "scripts/require-node-version.mjs"));
  return { root, project, git: (...args) => execFileSync("git", args, { cwd: project, env, encoding: "utf8" }) };
}

function createClone(t) {
  const clone = createProject(t);
  clone.git("init", "--quiet");
  return clone;
}

const startSession = (project, { cwd = project, ...options } = {}) =>
  spawnSync(process.execPath, [path.join(project, HOOK)], { cwd, env, input: '{"source":"startup"}', encoding: "utf8", ...options });

function assertSilent({ status, stdout, stderr }, message) {
  assert.deepEqual([status, stdout, stderr], [0, "", ""], message);
}

function assertNotice({ status, stdout, stderr }) {
  assert.deepEqual([status, stderr], [0, ""]);
  const { hookSpecificOutput } = JSON.parse(stdout);
  assert.deepEqual(Object.keys(hookSpecificOutput), ["hookEventName", "additionalContext"]);
  assert.equal(hookSpecificOutput.hookEventName, "SessionStart");
  assert.match(hookSpecificOutput.additionalContext, /scripts\/setup\.sh/);
}

test("the settings run it at every start of a session", () => {
  const { hooks } = JSON.parse(readFileSync(path.join(PROJECT_FILES, "dot-claude/settings.json"), "utf8"));
  const [{ matcher, hooks: commands }] = hooks.SessionStart;
  assert.equal(matcher, undefined);
  assert.deepEqual(commands[0].args, [`\${CLAUDE_PROJECT_DIR}/${HOOK}`]);
});

test("tells the agent in a new clone, and changes nothing", (t) => {
  const { project, git } = createClone(t);
  const settings = git("config", "--local", "--list");
  assertNotice(startSession(project));
  assert.equal(git("config", "--local", "--list"), settings);
});

test("says nothing when the hooks are on, however the folder is written", (t) => {
  const { project, git } = createClone(t);
  for (const hooksPath of [".githooks", ".githooks/", "./.githooks"]) {
    git("config", "core.hooksPath", hooksPath);
    assertSilent(startSession(project), hooksPath);
  }
});

test("gives the same answer from a subfolder", (t) => {
  const { project, git } = createClone(t);
  const cwd = path.join(project, "apps/shop");
  mkdirSync(cwd, { recursive: true });
  assertNotice(startSession(project, { cwd }));
  git("config", "core.hooksPath", ".githooks");
  assertSilent(startSession(project, { cwd }));
});

test("gives the same answer in a linked worktree", (t) => {
  const { root, project, git } = createClone(t);
  git("add", "--all");
  git("-c", "user.name=x", "-c", "user.email=x@example.com", "commit", "--quiet", "-m", "x");
  const worktree = path.join(root, "worktree");
  git("worktree", "add", "--quiet", worktree);
  assertNotice(startSession(worktree));
  git("config", "core.hooksPath", ".githooks");
  assertSilent(startSession(worktree));
});

test("tells the agent when git uses another hooks folder, where the setup script refuses", (t) => {
  const { project, git } = createClone(t);
  git("config", "core.hooksPath", ".husky/_");
  assertNotice(startSession(project));
});

test("tells the agent when the project is in a subfolder of another repo, which would look for the hooks there", (t) => {
  const { root, project } = createProject(t);
  execFileSync("git", ["init", "--quiet", root], { env });
  execFileSync("git", ["config", "core.hooksPath", ".githooks"], { cwd: root, env });
  assertNotice(startSession(project));
});

test("says nothing outside a git repo, or without git", (t) => {
  assertSilent(startSession(createProject(t).project));
  assertSilent(startSession(createClone(t).project, { env: { ...env, PATH: "" } }));
});
