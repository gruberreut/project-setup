#!/usr/bin/env node
// Runs the skill's current task check on another project's task files, which can be in
// an older format than the project's own check accepts. Only reads.
//
// Usage: node check-task-files.mjs <project> <bugTaskNumber>   (exit 1 lists the problems)
//   <bugTaskNumber>  the number the project files its bugs under: 0 for bugs 0.1, 0.2 and so on
import "../project-files/scripts/require-node-version.mjs";
import { statSync } from "node:fs";
import path from "node:path";
import { findTaskProblems } from "../project-files/scripts/tasks/check-tasks-consistency.mjs";
import { readTaskFiles } from "../project-files/scripts/tasks/task-sections.mjs";

function main() {
  const [project, bugTaskNumber, ...rest] = process.argv.slice(2);
  if (!project || !/^\d+$/.test(bugTaskNumber ?? "") || rest.length) throw new Error("name the project's folder, then the number it files bugs under, such as 0");
  const tasksFolder = path.join(project, "tasks");
  if (!statSync(tasksFolder, { throwIfNoEntry: false })?.isDirectory()) throw new Error(`there's no folder ${tasksFolder}`);
  const taskFiles = readTaskFiles(tasksFolder);
  // Without this, a project whose tasks are somewhere else would pass.
  if (taskFiles.length === 0) throw new Error(`${tasksFolder} has no task files`);

  const problems = findTaskProblems(taskFiles, Number(bugTaskNumber));
  if (problems.length === 0) {
    console.log(`${taskFiles.length} task files follow the current format.`);
    return;
  }
  console.error(`These task files don't follow the current format:\n\n  ${problems.join("\n  ")}`);
  process.exitCode = 1;
}

if (import.meta.main) {
  try {
    main();
  } catch (error) {
    console.error(`check-task-files: ${error.message}`);
    process.exitCode = 1;
  }
}
