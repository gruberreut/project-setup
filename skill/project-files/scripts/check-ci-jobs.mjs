#!/usr/bin/env node
// Checks the CI workflow's jobs, so that no part's checks can fail or be forgotten
// without blocking a merge: GitHub requires only the final job.
//
// Usage: node scripts/check-ci-jobs.mjs   (exit 1 lists the problems)
import "./require-node-version.mjs";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { readProcessSettingsOrExit } from "./process-settings.mjs";

const WORKFLOW = ".github/workflows/pr-checks.yml";
const FINAL_JOB = "all-checks-passed";
const JOBS_IN_EVERY_PROJECT = [
  { name: "process-checks", command: "scripts/check-process.sh" },
  { name: "secret-scan", command: "scripts/scan-for-secrets.sh --history" },
];

/**
 * Node can't read YAML without a package, so this expects the workflow's own layout.
 * @returns { jobs: Map of each job's name to its lines, unreadable: lines where a job's name was expected }
 */
function readJobs(workflow) {
  const lines = workflow.split(/\r?\n/).map((line) => line.replace(/(^|\s)#.*$/, "").trimEnd());
  const start = lines.indexOf("jobs:") + 1;
  const jobs = new Map();
  const unreadable = [];
  if (start === 0) return { jobs, unreadable };
  let jobLines = [];
  for (const line of lines.slice(start)) {
    if (/^\S/.test(line)) break; // the next top-level key
    const name = line.match(/^ {2}([\w-]+):$/)?.[1];
    if (name) jobs.set(name, (jobLines = []));
    else if (/^ {1,3}\S/.test(line)) unreadable.push(line);
    else jobLines.push(line);
  }
  return { jobs, unreadable };
}

/** Whether a step runs exactly this command, so that its result can't be ignored, and is never skipped. */
function alwaysRuns(jobLines, command) {
  const steps = [];
  for (const line of jobLines) {
    if (/^ {6}- /.test(line)) steps.push([]);
    steps.at(-1)?.push(line.replace(/^ {6}- /, "        "));
  }
  return steps.some((step) => step.includes(`        run: ${command}`) && !step.some((line) => /^ {8}if:/.test(line)));
}

/** @returns a message for each problem */
export function findCiJobProblems(workflow, parts) {
  const { jobs, unreadable } = readJobs(workflow);
  if (jobs.size === 0) return ['found no jobs; expected a line "jobs:", then each job\'s name indented by two spaces'];
  const problems = unreadable.map((line) => `can't read "${line.trim()}"; expected a job's name indented by two spaces, such as "  shop:"`);

  const expectedJobs = [...parts.map(({ name, folder }) => ({ name, command: `${folder}/check-all.sh` })), ...JOBS_IN_EVERY_PROJECT];
  for (const { name, command } of expectedJobs) {
    if (!jobs.has(name)) problems.push(`there's no job "${name}"`);
    else if (!alwaysRuns(jobs.get(name), command)) problems.push(`the job "${name}" needs a step with exactly "run: ${command}" and no "if"`);
  }
  for (const [name, lines] of jobs) {
    if (lines.some((line) => /\bcontinue-on-error:(?! *false$)/.test(line))) problems.push(`the job "${name}" uses continue-on-error, which can make a failure count as a success`);
  }

  const finalJob = jobs.get(FINAL_JOB);
  if (!finalJob) return [...problems, `there's no job "${FINAL_JOB}"`];
  if (!finalJob.some((line) => line.includes("needs.*.result"))) problems.push(`the job "${FINAL_JOB}" doesn't look at the other jobs' results ("needs.*.result")`);
  if (!finalJob.some((line) => /^ {4}if: (?:always\(\)|\$\{\{ *always\(\) *\}\})$/.test(line))) {
    problems.push(`the job "${FINAL_JOB}" lacks "if: always()", so GitHub would skip it after a failure and count it as passed`);
  }
  const needs = finalJob.map((line) => line.match(/^ {4}needs: \[(.*)\]$/)?.[1]).find((list) => list !== undefined);
  if (needs === undefined) return [...problems, `the job "${FINAL_JOB}" has no readable "needs"; expected one line, such as "    needs: [shop, process-checks]"`];
  const neededJobs = needs.split(",").map((name) => name.trim()).filter(Boolean);
  for (const name of jobs.keys()) {
    if (name !== FINAL_JOB && !neededJobs.includes(name)) problems.push(`"${name}" is missing from the "needs" of ${FINAL_JOB}, so its failure wouldn't block a merge`);
  }
  for (const name of neededJobs) {
    if (!jobs.has(name)) problems.push(`the "needs" of ${FINAL_JOB} names "${name}", which isn't a job`);
  }
  return problems;
}

function main() {
  process.chdir(path.join(import.meta.dirname, ".."));
  const { parts } = readProcessSettingsOrExit(".");
  const problems = existsSync(WORKFLOW) ? findCiJobProblems(readFileSync(WORKFLOW, "utf8"), parts) : ["the file doesn't exist"];
  if (problems.length === 0) {
    console.log("Every part has a CI job, and every CI job can block a merge.");
    return;
  }
  console.error(`${WORKFLOW} has problems:\n\n  ${problems.join("\n  ")}`);
  process.exitCode = 1;
}

if (import.meta.main) main();
