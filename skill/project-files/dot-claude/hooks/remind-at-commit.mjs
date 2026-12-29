#!/usr/bin/env node
// Claude Code runs this before a Bash command. When the command is a git commit, it
// reminds the agent of two steps that are easy to forget, and blocks nothing.
import "../../scripts/require-node-version.mjs";
import { readFileSync } from "node:fs";

// The agent may read this only after the commit has run, so it says what to do then.
const REMINDER =
  "Check two things for this commit; if it has already run, put what's missing in a follow-up on this branch. " +
  "(1) Task files: update tasks/ to reflect completed work if needed. " +
  "(2) Feedback: if the user's messages since the previous commit asked for a change, corrected something, or showed that something was unclear, " +
  "run the learn-from-feedback skill for each one that hasn't been through it, and show the user the result.";

/**
 * The filter in .claude/settings.json isn't enough: Claude Code also runs the hook
 * for a command it can't match, such as one with $(...).
 */
export const runsGitCommit = (command) => /(?:^|[^\w.-])git(?:\s+-[cC]\s+\S+)*\s+commit(?![\w-])/.test(command);

function main() {
  const { tool_input: toolInput } = JSON.parse(readFileSync(0, "utf8"));
  if (!runsGitCommit(toolInput?.command ?? "")) return;
  console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", additionalContext: REMINDER } }));
}

if (import.meta.main) main();
