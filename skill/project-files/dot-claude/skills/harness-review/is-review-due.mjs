#!/usr/bin/env node
// Says when a harness review is due: 10 merged PRs or a month after the last one.
// /finish-pr runs it after a merge, and .claude/settings.json when a session starts.
// It reads only this clone, so the PRs are the ones on origin/main as last fetched.
//
// Usage: node .claude/skills/harness-review/is-review-due.mjs [--session-start]
//   Prints a line when a review is due, and nothing when it isn't. Exit 1 says why it can't tell.
//   --session-start  prints the line as the JSON that makes Claude Code show it to the user
import "../../../scripts/require-node-version.mjs";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

const SIZE_FILE = ".claude/skills/harness-review/context-size.md";
const PRS_BETWEEN_REVIEWS = 10;

const isDate = (text) => /^\d{4}-\d{2}-\d{2}$/.test(text) && new Date(`${text}T00:00:00Z`).toJSON()?.slice(0, 10) === text;

/** @returns { date, reviewPr } from the last row for a review, or for the project's setup, which has no reviewPr */
export function findLastReview(sizeTable) {
  const reviews = sizeTable.split("\n").flatMap((line) => {
    const [, date, after] = line.split("|").map((cell) => cell.trim());
    const [isReview, reviewPr] = after?.match(/^(?:baseline|review PR #(\d+))$/) ?? [];
    return isReview ? [{ date, reviewPr: reviewPr && Number(reviewPr) }] : [];
  });
  const lastReview = reviews.at(-1);
  if (!lastReview) throw new Error(`${SIZE_FILE} has no row with "baseline" or "review PR #<N>" in "After"`);
  if (!isDate(lastReview.date)) throw new Error(`${SIZE_FILE}: the date in the last review's row, "${lastReview.date}", isn't a date such as 2027-01-31`);
  return lastReview;
}

/** Works for a squashed PR and for a merge commit. A direct push has no number. */
const prNumberOf = (subject) => Number(subject.match(/^Merge pull request #(\d+)\b|\(#(\d+)\)$/)?.slice(1).find(Boolean) ?? 0);

/** @param commits [{ date, subject }] on main, newest first */
export function countPrsSince({ date, reviewPr }, commits) {
  const prs = commits.map((commit) => ({ date: commit.date, number: prNumberOf(commit.subject) })).filter(({ number }) => number);
  if (!reviewPr) return prs.filter((pr) => pr.date > date).length;
  const position = prs.findIndex(({ number }) => number === reviewPr);
  if (position === -1) throw new Error(`PR #${reviewPr}, which the last review's row in ${SIZE_FILE} names, isn't on origin/main: it's still open, or the number is wrong`);
  return position;
}

/** Dates as text sort correctly even when the next month has no such day: 2027-02-31 comes right before 1 March. */
export function isMonthOver(start, today) {
  const [year, month, day] = start.split("-");
  const nextMonth = month === "12" ? `${Number(year) + 1}-01` : `${year}-${String(Number(month) + 1).padStart(2, "0")}`;
  return today >= `${nextMonth}-${day}`;
}

/** @returns the line for the user, or undefined when no review is due */
export function describeDueReview(lastReview, commits, today) {
  const prCount = countPrsSince(lastReview, commits);
  const reasons = [];
  if (prCount >= PRS_BETWEEN_REVIEWS) reasons.push(`${prCount} PRs were merged`);
  if (isMonthOver(lastReview.date, today)) reasons.push("a month or more has passed");
  if (!reasons.length) return undefined;
  const start = lastReview.reviewPr ? `the last one (${lastReview.date})` : `the project was set up (${lastReview.date})`;
  return `A harness review is due: ${reasons.join(" and ")} since ${start}. It checks which of the agent's rules and checks to keep, shorten or remove. To start it, type /harness-review.`;
}

function git(...args) {
  const { status, stdout } = spawnSync("git", args, { cwd: import.meta.dirname, encoding: "utf8", maxBuffer: Infinity });
  return status === 0 ? stdout.trim() : undefined;
}

function readCommitsOnMain() {
  if (git("rev-parse", "--verify", "--quiet", "refs/remotes/origin/main") === undefined) throw new Error("git finds no origin/main here");
  if (git("rev-parse", "--is-shallow-repository") !== "false") throw new Error("this clone has only part of the history. `git fetch --unshallow` gets the rest");
  // Without --first-parent, the commits inside a merged branch would count too.
  const log = git("log", "--first-parent", "--no-show-signature", "--format=%cs %s", "refs/remotes/origin/main");
  if (log === undefined) throw new Error("git can't read the history of origin/main");
  return log.split("\n").map((line) => ({ date: line.slice(0, 10), subject: line.slice(11) }));
}

/** Today in the local time zone, as YYYY-MM-DD. */
function getToday() {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, "0")).join("-");
}

function main() {
  const { values } = parseArgs({ options: { "session-start": { type: "boolean" } } });
  const sizeTable = readFileSync(path.join(import.meta.dirname, "context-size.md"), "utf8");
  const line = describeDueReview(findLastReview(sizeTable), readCommitsOnMain(), getToday());
  if (line) console.log(values["session-start"] ? JSON.stringify({ systemMessage: line }) : line);
}

if (import.meta.main) {
  try {
    main();
  } catch (error) {
    console.error(`Can't tell whether a harness review is due: ${error.message}`);
    process.exitCode = 1;
  }
}
