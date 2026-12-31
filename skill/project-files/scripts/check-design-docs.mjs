#!/usr/bin/env node
// Checks that every design doc opens with the "Tracked in" and "Status" lines of
// its template (documentation/templates/), that an approved one also has the
// "Decision records" line, and that the task sections and records they name exist.
//
// Usage: node scripts/check-design-docs.mjs   (exit 1 lists the problems)
import "./require-node-version.mjs";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseDecisions, readDecisionFiles } from "./decisions/decision-records.mjs";
import { readProcessSettingsOrExit } from "./process-settings.mjs";
import { parseTaskSections, readTaskFiles } from "./tasks/task-sections.mjs";

const DESIGN_DOCS_DIR = "documentation/techDesign";
const DESIGN_DOC_NAME = /^[^/]+\/(hld|lld)\.md$/;
const TRACKED_IN = /^Tracked in: (§ \d+(?:\.\d+)?(?:, § \d+(?:\.\d+)?)*)$/;
const STATUS = /^Status: (draft|approved)$/;
const DECISION_RECORDS = /^Decision records: (?:(\d{4}(?:, \d{4})*)|none (?:—|–|-+) *[^\s<-].*)$/;

/**
 * @param docs [{ file, text }], `file` being relative to documentation/techDesign
 * @param sectionNumbers the numbers of all task sections, as a Set of strings
 * @param recordNumbers the numbers of all decision records, as a Set of strings
 */
export function findDesignDocProblems(docs, sectionNumbers, recordNumbers) {
  return docs.flatMap(({ file, text }) => {
    if (!DESIGN_DOC_NAME.test(file)) return [`${file}: a design doc is <topic>/hld.md or <topic>/lld.md`];
    const problems = [];
    const [, , trackedInLine, , statusLine, , decisionRecordsLine] = text.split(/\r?\n/);
    const trackedIn = trackedInLine?.match(TRACKED_IN)?.[1];
    if (!trackedIn) problems.push(`${file}: line 3 isn't "Tracked in: § N" (or "§ N, § M")`);
    for (const [, number] of trackedIn?.matchAll(/§ ([\d.]+)/g) ?? []) {
      if (!sectionNumbers.has(number)) problems.push(`${file}: tracked in § ${number}, which doesn't exist`);
    }
    const status = statusLine?.match(STATUS)?.[1];
    if (!status) problems.push(`${file}: line 5 isn't "Status: draft" or "Status: approved"`);
    if (status === "approved") {
      const decisionRecords = decisionRecordsLine?.match(DECISION_RECORDS);
      if (!decisionRecords) problems.push(`${file}: is approved, but line 7 isn't "Decision records: NNNN, NNNN" or "Decision records: none — <reason>" (AGENTS.md § Decision Records)`);
      for (const number of decisionRecords?.[1]?.split(", ") ?? []) {
        if (!recordNumbers.has(number)) problems.push(`${file}: names decision record ${number}, which doesn't exist`);
      }
    }
    return problems;
  });
}

/** @returns [{ file, text }], empty in a project that has no design docs yet */
export function readDesignDocs(repoRoot) {
  const designDocsDir = path.join(repoRoot, DESIGN_DOCS_DIR);
  if (!existsSync(designDocsDir)) return [];
  return readdirSync(designDocsDir, { recursive: true })
    .filter((file) => file.endsWith(".md"))
    .map((file) => ({ file: file.split(path.sep).join("/"), text: readFileSync(path.join(designDocsDir, file), "utf8") }));
}

function main() {
  const repoRoot = path.join(import.meta.dirname, "..");
  const { bugTaskNumber, parts } = readProcessSettingsOrExit(repoRoot);
  const docs = readDesignDocs(repoRoot);
  const { sections } = parseTaskSections(readTaskFiles(path.join(repoRoot, "tasks")), bugTaskNumber);
  const { decisions } = parseDecisions(readDecisionFiles(repoRoot, parts), parts);

  const problems = findDesignDocProblems(docs, new Set(sections.map((section) => section.number)), new Set(decisions.map((decision) => decision.number)));
  if (problems.length === 0) {
    console.log(`${docs.length} design docs open with their fixed lines.`);
    return;
  }
  console.error(`These design docs in ${DESIGN_DOCS_DIR}/ don't follow documentation/templates/:\n\n  ${problems.join("\n  ")}`);
  process.exitCode = 1;
}

if (import.meta.main) main();
