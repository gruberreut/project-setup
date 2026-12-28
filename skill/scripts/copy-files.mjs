#!/usr/bin/env node
// Copies skill/project-files/ into a project, so the agent never retypes a file.
//
// Usage:
//   node copy-files.mjs <project> [--replace <path>]...
//     Copies every file the project doesn't have. One that exists is only
//     overwritten when it's named with --replace, which needs the user's approval.
//   node copy-files.mjs <project> --check-gaps
//     Exit 1 lists the {{GAPS}} still unfilled in the copied files.
//   node copy-files.mjs <project> --compare
//     Lists the project's files that are missing or differ from the skill's.
import "../project-files/scripts/require-node-version.mjs";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

const PROJECT_FILES = path.join(import.meta.dirname, "../project-files");
const DECISIONS_FOLDER = "documentation/decisions";
// Capitals only, so GitHub's ${{ expressions }} aren't gaps.
const GAP = /\{\{[A-Z][A-Z_]*\}\}/g;
const NOT_THE_PROJECTS_OWN = new Set([".git", "node_modules"]);

/** The file's path in a project: its name here is neutral, so that Claude Code doesn't load it as a real guide or skill. */
export const projectPathOf = (file) =>
  file
    .split("/")
    .map((name) => name.replace(/^dot-/, ".").replace(/\.template\.md$/, ".md"))
    .join("/");

/** Every file under root, relative to it, with "/" between folders. */
function listFiles(root, folder = "") {
  return readdirSync(path.join(root, folder), { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : 1))
    .flatMap((entry) => {
      const relativePath = path.posix.join(folder, entry.name);
      if (entry.isDirectory()) return NOT_THE_PROJECTS_OWN.has(entry.name) ? [] : listFiles(root, relativePath);
      return entry.isFile() && entry.name !== ".DS_Store" ? [relativePath] : [];
    });
}

const titleOf = (text) => text.match(/^# \S+ (.+)$/m)?.[1].trim();

/**
 * Where each of the skill's files goes. A decision record takes the next number in
 * the project, unless the project already has one with its title.
 * @returns [{ source, target, exists, recordNumber }], recordNumber only for a new record
 */
export function planCopies(sourceRoot, projectRoot) {
  const projectRecords = listFiles(projectRoot).filter((file) => /(?:^|\/)decisions\/\d{4}-[^/]*\.md$/.test(file));
  const recordByTitle = new Map(projectRecords.map((file) => [titleOf(readFileSync(path.join(projectRoot, file), "utf8")), file]));
  let highestNumber = Math.max(0, ...projectRecords.map((file) => Number(path.posix.basename(file).slice(0, 4))));

  return listFiles(sourceRoot).map((source) => {
    if (path.posix.dirname(source) !== DECISIONS_FOLDER) {
      const target = projectPathOf(source);
      return { source, target, exists: existsSync(path.join(projectRoot, target)) };
    }
    const existingRecord = recordByTitle.get(titleOf(readFileSync(path.join(sourceRoot, source), "utf8")));
    if (existingRecord) return { source, target: existingRecord, exists: true, isRecord: true };
    const recordNumber = String(++highestNumber).padStart(4, "0");
    // Here a record's name starts with its place in the order, such as 01-.
    const slug = path.posix.basename(source).replace(/^\d+-/, "");
    return { source, target: `${DECISIONS_FOLDER}/${recordNumber}-${slug}`, exists: false, isRecord: true, recordNumber };
  });
}

/**
 * @param options.replace paths in the project to overwrite
 * @param options.today YYYY-MM-DD, the date on new decision records
 * @returns { copied, replaced, skipped }, each a list of paths in the project
 */
export function copyFiles(sourceRoot, projectRoot, { replace = [], today }) {
  const copies = planCopies(sourceRoot, projectRoot);
  for (const file of replace) {
    const copy = copies.find(({ target }) => target === file);
    if (!copy) throw new Error(`--replace ${file}: the skill has no such file`);
    if (copy.isRecord) throw new Error(`--replace ${file}: an accepted decision record isn't rewritten`);
  }

  const result = { copied: [], replaced: [], skipped: [] };
  for (const { source, target, exists, recordNumber } of copies) {
    if (exists && !replace.includes(target)) {
      result.skipped.push(target);
      continue;
    }
    const from = path.join(sourceRoot, source);
    const to = path.join(projectRoot, target);
    mkdirSync(path.dirname(to), { recursive: true });
    if (recordNumber) {
      writeFileSync(to, readFileSync(from, "utf8").replaceAll("{{RECORD_NUMBER}}", recordNumber).replaceAll("{{SETUP_DATE}}", today));
    } else {
      copyFileSync(from, to); // keeps a script executable
    }
    (exists ? result.replaced : result.copied).push(target);
  }
  return result;
}

/** @returns [{ file, line, gap }] in the project's copies of the skill's files */
export function findGaps(sourceRoot, projectRoot) {
  return planCopies(sourceRoot, projectRoot)
    .filter(({ exists }) => exists)
    .flatMap(({ target }) =>
      readFileSync(path.join(projectRoot, target), "utf8")
        .split("\n")
        .flatMap((text, index) => (text.match(GAP) ?? []).map((gap) => ({ file: target, line: index + 1, gap }))),
    );
}

/**
 * @returns { missing, different }. A file with gaps always differs, since the project
 * filled them. A decision record is only looked for: an accepted one isn't rewritten.
 */
export function compareFiles(sourceRoot, projectRoot) {
  const missing = [];
  const different = [];
  for (const { source, target, exists, isRecord } of planCopies(sourceRoot, projectRoot)) {
    if (!exists) missing.push({ source, target });
    else if (!isRecord && !readFileSync(path.join(sourceRoot, source)).equals(readFileSync(path.join(projectRoot, target)))) different.push({ source, target });
  }
  return { missing, different };
}

/** Today in the local time zone, as YYYY-MM-DD. */
function getToday() {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, "0")).join("-");
}

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { replace: { type: "string", multiple: true }, "check-gaps": { type: "boolean" }, compare: { type: "boolean" } },
  });
  const [projectRoot] = positionals;
  if (positionals.length !== 1 || !existsSync(projectRoot)) throw new Error("name one existing project folder");
  const printList = (title, lines) => lines.length && console.log(`${title}:\n${lines.map((line) => `  ${line}`).join("\n")}`);

  if (values["check-gaps"]) {
    const gaps = findGaps(PROJECT_FILES, projectRoot);
    printList("Gaps left to fill", gaps.map(({ file, line, gap }) => `${file}:${line}  ${gap}`));
    if (gaps.length) process.exitCode = 1;
    else console.log("No gaps are left.");
    return;
  }
  if (values.compare) {
    const { missing, different } = compareFiles(PROJECT_FILES, projectRoot);
    const describe = ({ source, target }) => `${target}  (the skill's: ${path.join(PROJECT_FILES, source)})`;
    printList("Missing in the project", missing.map(describe));
    printList("Different in the project", different.map(describe));
    if (!missing.length && !different.length) console.log("The project's files are the same as the skill's.");
    return;
  }
  const { copied, replaced, skipped } = copyFiles(PROJECT_FILES, projectRoot, { replace: values.replace, today: getToday() });
  printList("Copied", copied);
  printList("Replaced", replaced);
  printList("Skipped, because the project already has them", skipped);
}

if (import.meta.main) {
  try {
    main();
  } catch (error) {
    console.error(`copy-files: ${error.message}`);
    process.exitCode = 1;
  }
}
