import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { describeDueReview, findLastReview, isMonthOver } from "../skill/project-files/dot-claude/skills/harness-review/is-review-due.mjs";

const PROJECT_FILES = path.join(import.meta.dirname, "../skill/project-files");
const REVIEW_FOLDER = ".claude/skills/harness-review";
const LONG_AGO = "2020-01-01";
const env = {
  ...process.env,
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_SYSTEM: "/dev/null",
  ...{ GIT_AUTHOR_NAME: "x", GIT_AUTHOR_EMAIL: "x@example.com", GIT_COMMITTER_NAME: "x", GIT_COMMITTER_EMAIL: "x@example.com" },
};

const daysAgo = (days) => {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, "0")).join("-");
};
const row = (date, after) => `| ${date} | ${after} | 50 | 900 | 0 | 950 | 150 |\n`;
const HEADER = "| Date | After | `CLAUDE.md` | `AGENTS.md` | `MEMORY.md` | Total | Skill descriptions |\n|---|---|---|---|---|---|---|\n";
/** Merged PRs with the numbers from first to last, newest first. */
const mergedPrs = (first, last, date = "2027-01-20") => Array.from({ length: last - first + 1 }, (_, index) => ({ date, subject: `Change (#${last - index})` }));

const REVIEW_5 = { date: "2027-01-15", reviewPr: 5 };
const BASELINE = { date: "2027-01-15", reviewPr: undefined };

test("a review is due after 10 merged PRs, not after 9", () => {
  assert.equal(describeDueReview(REVIEW_5, mergedPrs(1, 14), "2027-01-20"), undefined);
  assert.match(describeDueReview(REVIEW_5, mergedPrs(1, 15), "2027-01-20"), /is due: 10 PRs were merged since the last one \(2027-01-15\)\..* type \/harness-review\.$/);
});

test("a review is due a month after the last one, not the day before", () => {
  assert.equal(describeDueReview(REVIEW_5, mergedPrs(1, 6), "2027-02-14"), undefined);
  assert.match(describeDueReview(REVIEW_5, mergedPrs(1, 6), "2027-02-15"), /is due: a month or more has passed since the last one/);
  assert.match(describeDueReview(REVIEW_5, mergedPrs(1, 20), "2027-02-15"), /is due: 15 PRs were merged and a month or more has passed/);
});

test("a month ends on the same day, or on the 1st when the next month has no such day", () => {
  const firstDayAfter = { "2027-01-31": "2027-03-01", "2028-01-30": "2028-03-01", "2028-01-29": "2028-02-29", "2027-12-31": "2028-01-31", "2027-03-31": "2027-05-01" };
  const dayBefore = { "2027-01-31": "2027-02-28", "2028-01-30": "2028-02-29", "2028-01-29": "2028-02-28", "2027-12-31": "2028-01-30", "2027-03-31": "2027-04-30" };
  for (const [start, day] of Object.entries(firstDayAfter)) {
    assert.equal(isMonthOver(start, day), true, `${start} to ${day}`);
    assert.equal(isMonthOver(start, dayBefore[start]), false, `${start} to ${dayBefore[start]}`);
  }
});

test("after the setup, PRs merged on the same day don't count", () => {
  assert.equal(describeDueReview(BASELINE, mergedPrs(1, 12, "2027-01-15"), "2027-01-16"), undefined);
  assert.equal(describeDueReview(BASELINE, [...mergedPrs(3, 11, "2027-01-16"), ...mergedPrs(1, 2, "2027-01-15")], "2027-01-16"), undefined);
  assert.match(describeDueReview(BASELINE, [...mergedPrs(3, 12, "2027-01-16"), ...mergedPrs(1, 2, "2027-01-15")], "2027-01-16"), /10 PRs were merged since the project was set up \(2027-01-15\)/);
});

test("after a review, PRs merged later the same day count", () => {
  assert.match(describeDueReview(REVIEW_5, mergedPrs(1, 15, "2027-01-15"), "2027-01-15"), /10 PRs/);
});

test("only commits that came from a PR count", () => {
  const others = ["Fix a typo", "Follow up on (#7) here", 'Revert "Change (#8)"', "Merge branch 'main'", "#9", "Change (#)"].map((subject) => ({ date: "2027-01-20", subject }));
  assert.equal(describeDueReview(REVIEW_5, [...others, ...mergedPrs(5, 14)], "2027-01-20"), undefined);
  const mergeCommit = { date: "2027-01-20", subject: "Merge pull request #15 from owner/branch" };
  assert.match(describeDueReview(REVIEW_5, [mergeCommit, ...others, ...mergedPrs(5, 14)], "2027-01-20"), /10 PRs/);
});

test("a review PR that isn't on main gives an error, even when the date is long past", () => {
  assert.throws(() => describeDueReview({ date: LONG_AGO, reviewPr: 99 }, mergedPrs(1, 15), "2027-01-20"), /PR #99.*isn't on origin\/main: it's still open, or the number is wrong/);
});

test("the last review is the last row for a review or the setup", () => {
  assert.deepEqual(findLastReview(HEADER + row("2027-01-15", "baseline")), BASELINE);
  assert.deepEqual(findLastReview(HEADER + row("2026-12-01", "baseline") + row("2027-01-15", "review PR #5") + row("2027-01-19", "a shorter guide")), REVIEW_5);
});

test("a table without a usable row gives an error", () => {
  for (const text of ["", HEADER, `${HEADER}{{BASELINE_ROW}}\n`, HEADER + row("2027-01-15", "review PR #<N>")]) assert.throws(() => findLastReview(text), /has no row with/);
  for (const date of ["", "15 January", "2027-02-30", "2027-13-01"]) assert.throws(() => findLastReview(HEADER + row(date, "baseline")), /isn't a date/);
});

/** A project whose origin/main has the given commits, without a real remote. */
function createProject(t, { rows = row(LONG_AGO, "baseline"), subjects = ["Set up the project"], origin = true } = {}) {
  const project = path.join(mkdtempSync(path.join(tmpdir(), "review due ")), "project");
  t.after(() => rmSync(path.dirname(project), { recursive: true, force: true }));
  cpSync(path.join(PROJECT_FILES, "dot-claude/skills/harness-review"), path.join(project, REVIEW_FOLDER), { recursive: true });
  cpSync(path.join(PROJECT_FILES, "scripts/require-node-version.mjs"), path.join(project, "scripts/require-node-version.mjs"));
  const sizeFile = path.join(project, REVIEW_FOLDER, "context-size.md");
  writeFileSync(sizeFile, readFileSync(sizeFile, "utf8").replace("{{BASELINE_ROW}}\n", rows));
  const git = (...args) => execFileSync("git", args, { cwd: project, env, encoding: "utf8" });
  git("init", "--quiet", "-b", "main");
  const commit = (subject) => git("commit", "--quiet", "--allow-empty", "-m", subject);
  subjects.forEach(commit);
  const publish = () => git("update-ref", "refs/remotes/origin/main", "main");
  if (origin) publish();
  return { project, sizeFile, git, commit, publish };
}

const runScript = (project, ...args) => {
  const { status, stdout, stderr } = spawnSync(process.execPath, [path.join(project, REVIEW_FOLDER, "is-review-due.mjs"), ...args], { cwd: tmpdir(), env, encoding: "utf8" });
  return { status, stdout, stderr };
};

const { hooks } = JSON.parse(readFileSync(path.join(PROJECT_FILES, "dot-claude/settings.json"), "utf8"));
const sessionStart = hooks.SessionStart.find((group) => group.hooks.some(({ command }) => command.includes("is-review-due.mjs")));

/** Runs the command in the settings file as Claude Code does. */
function startSession(project, extraEnv = {}) {
  const { status, stdout, stderr } = spawnSync("/bin/sh", ["-c", sessionStart.hooks[0].command], { cwd: project, env: { ...env, CLAUDE_PROJECT_DIR: project, ...extraEnv }, encoding: "utf8" });
  return { status, stdout, stderr };
}

const SILENT = { status: 0, stdout: "", stderr: "" };

function assertCantTell(project, reason) {
  for (const args of [[], ["--session-start"]]) {
    const { status, stdout, stderr } = runScript(project, ...args);
    assert.deepEqual([status, stdout], [1, ""]);
    assert.match(stderr, /^Can't tell whether a harness review is due: /);
    assert.match(stderr, reason);
  }
  assert.deepEqual(startSession(project), SILENT);
}

test("the settings run it when a session starts, is resumed or is cleared, but not after a summary", () => {
  assert.equal(sessionStart.matcher, "startup|resume|clear");
});

test("a due review is one line for /finish-pr, and the same line for the user when a session starts", (t) => {
  const { project } = createProject(t);
  const { status, stdout, stderr } = runScript(project);
  assert.deepEqual([status, stderr], [0, ""]);
  assert.match(stdout, /^A harness review is due: a month or more has passed since the project was set up.*\n$/);
  const session = startSession(project);
  assert.deepEqual([session.status, session.stderr], [0, ""]);
  assert.deepEqual(JSON.parse(session.stdout), { systemMessage: stdout.trim() });
});

test("prints nothing when no review is due", (t) => {
  const { project } = createProject(t, { rows: row(daysAgo(3), "baseline"), subjects: ["Set up the project", "A change (#1)"] });
  assert.deepEqual(runScript(project), SILENT);
  assert.deepEqual(startSession(project), SILENT);
});

test("counts the PRs on origin/main, not the ones that are only on local main", (t) => {
  const subjects = Array.from({ length: 10 }, (_, index) => `Change (#${index + 1})`);
  const { project, commit, publish } = createProject(t, { rows: row(daysAgo(0), "review PR #1"), subjects });
  commit("Change (#11)");
  assert.deepEqual(runScript(project), SILENT);
  publish();
  assert.match(runScript(project).stdout, /10 PRs were merged/);
});

test("counts a merged branch once, whatever its commits are called", (t) => {
  const { project, git, commit, publish } = createProject(t, { rows: row(daysAgo(0), "review PR #1"), subjects: ["Change (#1)"] });
  git("switch", "--quiet", "-c", "feat/cart");
  for (let number = 100; number < 112; number++) commit(`Inner change (#${number})`);
  git("switch", "--quiet", "main");
  git("merge", "--quiet", "--no-ff", "-m", "Merge pull request #2 from owner/feat/cart", "feat/cart");
  publish();
  assert.deepEqual(runScript(project), SILENT);
  for (let number = 3; number < 12; number++) commit(`Change (#${number})`);
  publish();
  assert.match(runScript(project).stdout, /10 PRs were merged/);
});

test("can't tell while the review's PR is open, or when its number is wrong", (t) => {
  assertCantTell(createProject(t, { rows: row(LONG_AGO, "baseline") + row(LONG_AGO, "review PR #7") }).project, /PR #7/);
});

test("can't tell without a readable file or a usable row", (t) => {
  const { project, sizeFile } = createProject(t, { rows: "{{BASELINE_ROW}}\n" });
  assertCantTell(project, /has no row/);
  rmSync(sizeFile);
  assertCantTell(project, /ENOENT/);
  mkdirSync(sizeFile);
  assertCantTell(project, /EISDIR/);
});

test("can't tell without origin/main, or outside a git repo", (t) => {
  const { project } = createProject(t, { origin: false });
  assertCantTell(project, /no origin\/main/);
  rmSync(path.join(project, ".git"), { recursive: true });
  assertCantTell(project, /no origin\/main/);
});

test("can't tell in a shallow clone", (t) => {
  const { project, git } = createProject(t, { subjects: ["Change (#1)", "Change (#2)"] });
  git("add", "--all");
  git("commit", "--quiet", "-m", "Files (#3)");
  const clone = path.join(path.dirname(project), "clone");
  execFileSync("git", ["clone", "--quiet", "--depth", "1", `file://${project}`, clone], { env });
  assertCantTell(clone, /only part of the history/);
});

test("a session starts silently with Node missing or too old, or without the script", (t) => {
  const { project } = createProject(t);
  assert.deepEqual(startSession(project, { PATH: "/nonexistent" }), SILENT);
  const bin = path.join(path.dirname(project), "bin");
  mkdirSync(bin);
  // Fails as require-node-version.mjs does, which tests/check-old-node.sh runs with a real old Node.
  writeFileSync(path.join(bin, "node"), '#!/bin/sh\necho "Node 20.0.0 is too old for this script." >&2\nexit 1\n');
  chmodSync(path.join(bin, "node"), 0o755);
  assert.deepEqual(startSession(project, { PATH: bin }), SILENT);
  rmSync(path.join(project, REVIEW_FOLDER, "is-review-due.mjs"));
  assert.deepEqual(startSession(project), SILENT);
});
