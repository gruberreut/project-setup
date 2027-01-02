import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { shortenLog } from "./wait-for-ci.mjs";

/**
 * Waits for CI in a repo with one commit, with a fake GitHub CLI.
 * @param options.answers what GitHub says about the runs, one after another; the last one
 *   repeats. Each is a list of runs, whose commit is the repo's unless it's given, or an error's text.
 */
function waitForCi(t, { answers, jobs = [], log = "", seconds = "1", detach = false }) {
  const folder = realpathSync(mkdtempSync(path.join(tmpdir(), "wait-for-ci-test-")));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" };
  const git = (...args) => execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", ...args], { cwd: folder, env, encoding: "utf8", stdio: "pipe" }).trim();
  git("init", "-b", "feat/part");
  git("commit", "--allow-empty", "-m", "Start");
  if (detach) git("checkout", "--detach");
  const head = git("rev-parse", "HEAD");
  const run = (details) => ({ id: 7, path: ".github/workflows/pr-checks.yml", head_sha: head, html_url: "https://example.com/7", ...details });
  const data = { answers: answers.map((answer) => (Array.isArray(answer) ? { workflow_runs: answer.map(run) } : answer)), jobs: { jobs }, log };
  writeFileSync(path.join(folder, "data.json"), JSON.stringify(data));
  const calls = path.join(folder, "calls");
  writeFileSync(calls, "");
  const fake = `#!${process.execPath}
const fs = require("node:fs");
const { answers, jobs, log } = JSON.parse(fs.readFileSync(${JSON.stringify(path.join(folder, "data.json"))}, "utf8"));
const args = process.argv.slice(2).join(" ");
const fail = (text) => { console.error(text); process.exit(1); };
if (args.includes("/actions/runs?")) {
  const asked = fs.readFileSync(${JSON.stringify(calls)}, "utf8").split("\\n").filter((line) => line.includes("/actions/runs?")).length;
  fs.appendFileSync(${JSON.stringify(calls)}, args + "\\n");
  const answer = answers[Math.min(asked, answers.length - 1)];
  typeof answer === "string" ? fail(answer) : console.log(JSON.stringify(answer));
} else if (args.includes("/jobs?")) typeof jobs.jobs === "string" ? fail(jobs.jobs) : console.log(JSON.stringify(jobs));
else if (args.startsWith("run view")) log === null ? fail("log not found") : process.stdout.write(log);
else fail("unexpected: " + args);
`;
  writeFileSync(path.join(folder, "gh"), fake, { mode: 0o755 });
  const { status, stdout, stderr } = spawnSync(process.execPath, [path.join(import.meta.dirname, "wait-for-ci.mjs"), "--repo", "someone/app", "--wait-seconds", seconds], {
    cwd: folder,
    env: { ...env, PATH: `${folder}${path.delimiter}${env.PATH}` },
    encoding: "utf8",
  });
  return { status, stdout, stderr, head, calls: readFileSync(calls, "utf8").trim().split("\n") };
}

const PASSED = { status: "completed", conclusion: "success" };
const FAILED = { status: "completed", conclusion: "failure" };

test("waits for a run that doesn't exist yet, then lists its jobs", (t) => {
  const { status, stdout, calls, head } = waitForCi(t, { answers: [[], [{ status: "in_progress" }], [PASSED]], jobs: [{ name: "web", conclusion: "success" }], seconds: "4" });
  assert.equal(status, 0);
  assert.match(stdout, /^CI passed, run 7 for commit \w{7} on feat\/part\n.*\n {2}success web\n$/);
  assert.equal(calls.length, 3);
  assert.match(calls[0], new RegExp(`branch=feat%2Fpart&head_sha=${head}`));
});

test("says that CI hasn't finished, or that there's no run", (t) => {
  const running = waitForCi(t, { answers: [[{ status: "queued" }]] });
  assert.equal(running.status, 2);
  assert.match(running.stdout, /^Not finished: run 7 .* is queued/);
  const none = waitForCi(t, { answers: [[]] });
  assert.equal(none.status, 2);
  assert.match(none.stdout, /^Not finished: GitHub has no run yet/);
});

test("doesn't count the success of another workflow, commit or older run", (t) => {
  for (const other of [{ path: ".github/workflows/deploy.yml" }, { head_sha: "0".repeat(40) }]) {
    assert.equal(waitForCi(t, { answers: [[{ ...PASSED, ...other }]] }).status, 2);
  }
  const { status, stdout } = waitForCi(t, { answers: [[{ ...FAILED, id: 8 }, PASSED]] });
  assert.equal(status, 1);
  assert.match(stdout, /^CI didn't pass: failure, run 8 /);
});

test("shows why a job failed, and every other result that isn't a success", (t) => {
  const jobs = [{ name: "web", conclusion: "failure" }, { name: "secret-scan", conclusion: "success" }];
  const { status, stdout } = waitForCi(t, { answers: [[FAILED]], jobs, log: "web\tRun tests\t2026-01-01T10:00:00.123Z expected 2\n" });
  assert.equal(status, 1);
  assert.match(stdout, / {2}failure web\n {2}success secret-scan\n--- the end of the log of web\nexpected 2\n--- the whole log: gh run view 7 --repo someone\/app --log-failed\n$/);
  for (const conclusion of ["cancelled", "timed_out", "action_required", null]) assert.equal(waitForCi(t, { answers: [[{ status: "completed", conclusion }]], log: null }).status, 1);
});

test("goes on after a short problem, and never takes a lasting one for a result", (t) => {
  assert.equal(waitForCi(t, { answers: ["HTTP 502", [PASSED]], seconds: "2" }).status, 0);
  for (const options of [{ answers: ["HTTP 401: Bad credentials"] }, { answers: [[PASSED]], jobs: "HTTP 500" }, { answers: [[PASSED]], detach: true }]) {
    const { status, stdout, stderr } = waitForCi(t, options);
    assert.deepEqual([status, stdout], [1, ""]);
    assert.match(stderr, /the result is unknown: /);
  }
});

test("shortens each job's log, and leaves out the final job's when another one failed", () => {
  const lines = (job, count) => Array.from({ length: count }, (_, index) => `${job}\tstep\t2026-01-01T10:00:00.1Z \u001b[31mline ${index + 1}\u001b[0m`);
  const text = shortenLog([...lines("web", 40), ...lines("all-checks-passed", 1)].join("\n"));
  assert.equal(text.split("\n").length, 31);
  assert.match(text, /^--- the end of the log of web\nline 11\n/);
  assert.match(text, /line 40$/);
  assert.match(shortenLog(lines("all-checks-passed", 1).join("\n")), /line 1$/);
});
