#!/usr/bin/env node
// Claude Code runs this when a session starts. Git doesn't turn on a project's hooks
// when it's cloned, and nothing else shows that they're off. So it tells the agent,
// and changes nothing itself.
import "../../scripts/require-node-version.mjs";
import { spawnSync } from "node:child_process";
import path from "node:path";

const PROJECT = path.join(import.meta.dirname, "../..");

const NOTICE =
  "This project's git hooks are off in this clone, so commits and pushes skip its checks, including the one for secrets. " +
  "scripts/setup.sh turns them on, and has to run before the first commit. " +
  "If it refuses, the user needs to know what it says before anything is committed.";

function main() {
  // Prints the folder that git takes hooks from, whether or not core.hooksPath is set.
  const { status, stdout } = spawnSync("git", ["rev-parse", "--git-path", "hooks"], { cwd: PROJECT, encoding: "utf8" });
  if (status !== 0) return; // no git, or not a git repo
  if (path.resolve(PROJECT, stdout.trim()) === path.join(PROJECT, ".githooks")) return;
  console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: NOTICE } }));
}

if (import.meta.main) main();
