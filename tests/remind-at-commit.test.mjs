import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { runsGitCommit } from "../skill/project-files/dot-claude/hooks/remind-at-commit.mjs";

const HOOK = path.join(import.meta.dirname, "../skill/project-files/dot-claude/hooks/remind-at-commit.mjs");
const runHook = (command) => spawnSync("node", [HOOK], { input: JSON.stringify({ tool_input: { command } }), encoding: "utf8" });

test("recognizes a commit, also in a longer command", () => {
  for (const command of ["git commit", "git commit -m x", "git add . && git commit -m x", "git -C apps/shop commit", "git -c user.name=x commit", "(git commit)"]) {
    assert.equal(runsGitCommit(command), true, command);
  }
  for (const command of ["git status", "git log --grep commit", "git commit-tree abc", "echo $(date)", "legit commit"]) {
    assert.equal(runsGitCommit(command), false, command);
  }
});

test("the filter in the settings lets every form of a commit through", () => {
  const settings = JSON.parse(readFileSync(path.join(path.dirname(HOOK), "../settings.json"), "utf8"));
  assert.equal(settings.hooks.PreToolUse[0].hooks[0].if, "Bash(git *)");
});

test("gives Claude the reminder at a commit, and blocks nothing", () => {
  const { status, stdout } = runHook("git commit -m x");
  assert.equal(status, 0);
  const { hookSpecificOutput } = JSON.parse(stdout);
  assert.deepEqual(Object.keys(hookSpecificOutput), ["hookEventName", "additionalContext"]);
  assert.match(hookSpecificOutput.additionalContext, /learn-from-feedback/);
});

test("says nothing for another command", () => {
  const { status, stdout, stderr } = runHook("echo $(date)");
  assert.deepEqual([status, stdout, stderr], [0, "", ""]);
});
