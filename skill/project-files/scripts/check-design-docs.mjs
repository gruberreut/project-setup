#!/usr/bin/env node
// Checks that every design doc opens with the "Tracked in" and "Status" lines of
// its template (documentation/templates/), and that the task sections it names
// exist.
//
// Usage: node scripts/check-design-docs.mjs   (exit 1 lists the problems)
import "./require-node-version.mjs";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { readProcessSettingsOrExit } from "./process-settings.mjs";
import { parseTaskSections, readTaskFiles } from "./tasks/task-sections.mjs";

const DESIGN_DOCS_DIR = "documentation/techDesign";
const DESIGN_DOC_NAME = /^[^/]+\/(hld|lld)\.md$/;
const TRACKED_IN = /^Tracked in: (§ \d+(?:\.\d+)?(?:, § \d+(?:\.\d+)?)*)$/;
const STATUS = /^Status: (draft|approved)$/;

/**
 * @param docs [{ file, text }], `file` being relative to documentation/techDesign
 * @param sectionNumbers the numbers of all task sections, as a Set of strings
 */
export function findDesignDocProblems(docs, sectionNumbers) {
  return docs.flatMap(({ file, text }) => {
    if (!DESIGN_DOC_NAME.test(file)) return [`${file}: a design doc is <topic>/hld.md or <topic>/lld.md`];
    const problems = [];
    const [, , trackedInLine, , statusLine] = text.split(/\r?\n/);
    const trackedIn = trackedInLine?.match(TRACKED_IN)?.[1];
    if (!trackedIn) problems.push(`${file}: line 3 isn't "Tracked in: § N" (or "§ N, § M")`);
    for (const [, number] of trackedIn?.matchAll(/§ ([\d.]+)/g) ?? []) {
      if (!sectionNumbers.has(number)) problems.push(`${file}: tracked in § ${number}, which doesn't exist`);
    }
    if (!STATUS.test(statusLine ?? "")) problems.push(`${file}: line 5 isn't "Status: draft" or "Status: approved"`);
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
  const { bugTaskNumber } = readProcessSettingsOrExit(repoRoot);
  const docs = readDesignDocs(repoRoot);
  const { sections } = parseTaskSections(readTaskFiles(path.join(repoRoot, "tasks")), bugTaskNumber);

  const problems = findDesignDocProblems(docs, new Set(sections.map((section) => section.number)));
  if (problems.length === 0) {
    console.log(`${docs.length} design docs open with their fixed lines.`);
    return;
  }
  console.error(`These design docs in ${DESIGN_DOCS_DIR}/ don't follow documentation/templates/:\n\n  ${problems.join("\n  ")}`);
  process.exitCode = 1;
}

if (import.meta.main) main();
