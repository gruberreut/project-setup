#!/usr/bin/env node
// Builds a small project from the files the skill copies, and runs the process
// checks in it. Catches a file that works alone but not with the others.
//
// Usage: node tests/check-sample-project.mjs [--keep]
//   --keep  don't delete the project, and print where it is
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const COPY_FILES = path.join(import.meta.dirname, "../skill/scripts/copy-files.mjs");
/** What the agent would write into the gaps. */
const GAP_VALUES = {
  PROJECT_NAME: "Corner Shop",
  PROJECT_DESCRIPTION: "an app that takes orders for a small shop.",
  PART_ROWS: "| (none yet) | The application's parts | – |",
  COMMANDS: "scripts/next-number.sh section   # the next free task number",
  HOW_TO_TRY_THE_APP: "There's nothing to run yet.",
  BUG_TASK_NUMBER: "0",
  BASELINE_ROW: "| 2027-01-15 | baseline | 50 | 900 | 0 | 950 | 150 |",
};

const project = mkdtempSync(path.join(tmpdir(), "sample-project-"));
const at = (file) => path.join(project, file);

function run(command, args, { shouldFail = false } = {}) {
  const { status, stdout, stderr } = spawnSync(command, args, { cwd: project, encoding: "utf8" });
  const output = `${stdout}${stderr}`;
  assert.equal(status !== 0, shouldFail, `${command} ${args.join(" ")} ${shouldFail ? "should have failed" : "failed"}:\n${output}`);
  return output;
}

function fillGaps() {
  const gapLines = run("node", [COPY_FILES, project, "--check-gaps"], { shouldFail: true });
  const files = new Set([...gapLines.matchAll(/^ {2}(.+):\d+ {2}\{\{/gm)].map(([, file]) => file));
  for (const file of files) {
    const text = readFileSync(at(file), "utf8").replace(/\{\{([A-Z_]+)\}\}/g, (gap, name) => GAP_VALUES[name] ?? gap);
    writeFileSync(at(file), text);
  }
  run("node", [COPY_FILES, project, "--check-gaps"]);
}

try {
  run("git", ["init", "--quiet", "-b", "main"]);
  run("node", [COPY_FILES, project]);
  fillGaps();
  writeFileSync(at("scripts/process-settings.json"), JSON.stringify({ bugTaskNumber: 0, parts: [] }, null, 2));
  console.log(run("scripts/check-process.sh", []).trim());
  assert.match(run("node", ["scripts/decisions/decision-index.mjs", "--area", "process"]), /^10 decision records for process\n {2}0001 /);

  assert.doesNotMatch(run("node", [COPY_FILES, project]), /^(Copied|Replaced)/m);

  appendFileSync(at("AGENTS.md"), "\nSee `guidelines/GONE.md`.\n");
  assert.match(run("scripts/check-process.sh", [], { shouldFail: true }), /guidelines\/GONE\.md/);
  console.log("The sample project passes its checks, and fails them on a mistake.");
} finally {
  if (process.argv.includes("--keep")) console.log(`Kept in ${project}`);
  else rmSync(project, { recursive: true, force: true });
}
