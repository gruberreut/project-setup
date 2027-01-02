#!/usr/bin/env node
// Waits for the PR checks of the last commit on the current branch, then prints each job's
// result, and the end of the log of each job that failed. Only reads.
//
// Usage: node wait-for-ci.mjs --repo <owner>/<name> [--wait-seconds <n>]
//   Run it in the project, on the branch that was pushed.
//   --wait-seconds  75 unless given, so that it ends before an agent's command is stopped
// Exit 0: CI passed. Exit 1: it didn't, or the result couldn't be found out. Exit 2: it hasn't
// finished. The first line of the output says which.
import "../project-files/scripts/require-node-version.mjs";
import { execFileSync } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs, stripVTControlCharacters } from "node:util";
import { callGitHub, parseRepo, runGh } from "./run-gh.mjs";

const WORKFLOW = ".github/workflows/pr-checks.yml";
const FINAL_JOB = "all-checks-passed";
const LOG_LINES_PER_JOB = 30;
const FAILURES_IN_A_ROW = 3;
const SECONDS_PER_REQUEST = 10;

const git = (...args) => execFileSync("git", args, { encoding: "utf8", stdio: "pipe" }).trim();

/** @returns GitHub's newest run for the commit, or undefined. Runs of other workflows don't count. */
function findRun(repo, branch, commit) {
  const query = new URLSearchParams({ branch, head_sha: commit, per_page: "100" });
  const { workflow_runs: runs } = callGitHub(`repos/${repo}/actions/runs?${query}`, { seconds: SECONDS_PER_REQUEST });
  return runs.find(({ path, head_sha: sha }) => path.split("@")[0] === WORKFLOW && sha === commit);
}

/** @returns the newest run, finished or not, or undefined if there's none when the time is over */
async function waitForRun(repo, branch, commit, seconds) {
  const end = Date.now() + seconds * 1000;
  const pause = Math.min(8000, seconds * 250);
  let failures = 0;
  for (;;) {
    let run;
    try {
      run = findRun(repo, branch, commit);
      failures = 0;
    } catch (error) {
      failures += 1;
      if (failures === FAILURES_IN_A_ROW || Date.now() + pause > end) throw error;
    }
    if (run?.status === "completed" || Date.now() + pause > end) return run;
    await sleep(pause);
  }
}

/**
 * @param log lines of "<job>\t<step>\t<time> <text>", as gh prints them
 * @returns the end of each job's log. The final job's only repeats that another one failed.
 */
export function shortenLog(log) {
  const jobs = new Map();
  for (const line of stripVTControlCharacters(log).split("\n")) {
    const [job, , ...text] = line.split("\t");
    if (text.length === 0) continue;
    if (!jobs.has(job)) jobs.set(job, []);
    jobs.get(job).push(text.join("\t").replace(/^\uFEFF?\d{4}-\d\d-\d\dT[\d:.]+Z ?/, "").slice(0, 300));
  }
  if (jobs.size > 1) jobs.delete(FINAL_JOB);
  return [...jobs].map(([job, lines]) => `--- the end of the log of ${job}\n${lines.slice(-LOG_LINES_PER_JOB).join("\n").trim()}`).join("\n");
}

async function main() {
  const { values } = parseArgs({ options: { repo: { type: "string" }, "wait-seconds": { type: "string", default: "75" } } });
  const repo = parseRepo(values.repo);
  const seconds = Number(values["wait-seconds"]);
  if (!(seconds > 0)) throw new Error("--wait-seconds needs a number above 0");
  const branch = git("branch", "--show-current");
  if (!branch) throw new Error("no branch is checked out");
  const commit = git("rev-parse", "HEAD");
  const commitText = `commit ${commit.slice(0, 7)} on ${branch}`;

  const run = await waitForRun(repo, branch, commit, seconds);
  if (!run) {
    console.log(`Not finished: GitHub has no run yet for ${commitText}. Run this again. If that doesn't help, check that the commit is pushed and, on another branch than main, that its PR is open and has no conflicts.`);
    process.exitCode = 2;
    return;
  }
  if (run.status !== "completed") {
    console.log(`Not finished: run ${run.id} for ${commitText} is ${run.status}. Run this again.`);
    process.exitCode = 2;
    return;
  }
  const { jobs } = callGitHub(`repos/${repo}/actions/runs/${run.id}/jobs?per_page=100`, { seconds: SECONDS_PER_REQUEST });
  const passed = run.conclusion === "success";
  console.log(`${passed ? "CI passed" : `CI didn't pass: ${run.conclusion}`}, run ${run.id} for ${commitText}\n${run.html_url}`);
  for (const { name, conclusion } of jobs) console.log(`  ${conclusion} ${name}`);
  if (passed) return;

  process.exitCode = 1;
  const logCommand = ["run", "view", String(run.id), "--repo", repo, "--log-failed"];
  try {
    console.log(shortenLog(runGh(logCommand)));
  } catch (error) {
    console.log(`The log couldn't be read: ${error.message}`);
  }
  console.log(`--- the whole log: gh ${logCommand.join(" ")}`);
}

if (import.meta.main) {
  try {
    await main();
  } catch (error) {
    console.error(`wait-for-ci: the result is unknown: ${(error.stderr || error.message).trim()}`);
    process.exitCode = 1;
  }
}
