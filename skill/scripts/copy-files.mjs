#!/usr/bin/env node
// Copies skill/project-files/ into a project, or parts of the TypeScript preset, so the
// agent never retypes a file.
//
// Usage:
//   node copy-files.mjs <project> [--replace <path>]...
//     Copies every file the project doesn't have. One that exists is only
//     overwritten when it's named with --replace, which needs the user's approval
//     and only works for scripts/. Any other file can hold the project's own rules.
//   node copy-files.mjs <project> --check-gaps
//     Exit 1 lists the {{GAPS}} still unfilled in the copied files, and the files
//     that were never copied.
//   node copy-files.mjs <project> --compare
//     Lists the project's files that are missing or differ from the skill's.
//   node copy-files.mjs <project> --typescript <kind>:<folder>... [--check-gaps]
//     The same for the TypeScript preset instead of the process files: what all parts
//     share goes in the project's root, and each part in its folder. For example:
//     --typescript react-vite:apps/shop --typescript library:packages/prices
//     --typescript root copies only what's shared, for a part that has no preset.
// The project must be a git repo, since git knows which files are the project's own.
import "../project-files/scripts/require-node-version.mjs";
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

const PROJECT_FILES = path.join(import.meta.dirname, "../project-files");
const TYPESCRIPT_PRESET = path.join(import.meta.dirname, "../typescript");
/** The preset's folder for what all parts share. Each of its other folders is a kind of part. */
const SHARED_FOLDER = "root";
const PART_KINDS = readdirSync(TYPESCRIPT_PRESET, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && entry.name !== SHARED_FOLDER)
  .map(({ name }) => name);
// The preset's files point to the root as ../../, so a part is always two folders deep.
const PART_FOLDER = /^(?:apps|packages)\/([a-z][a-z0-9]*(?:-[a-z0-9]+)*)$/;
const DECISIONS_FOLDER = "documentation/decisions";
// Capitals only, so GitHub's ${{ expressions }} aren't gaps.
const GAP = /\{\{[A-Z][A-Z_]*\}\}/g;
const DECISION_RECORD = /(?:^|\/)decisions\/(\d{4})-[^/]*\.md$/;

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
      if (entry.isDirectory()) return listFiles(root, relativePath);
      return entry.isFile() && entry.name !== ".DS_Store" ? [relativePath] : [];
    });
}

const git = (projectRoot, ...args) => execFileSync("git", args, { cwd: projectRoot, encoding: "utf8", stdio: "pipe", maxBuffer: Infinity });
const splitPaths = (output) => output.split("\0").filter(Boolean);

/** Leaves out what git ignores, such as dependencies and other worktrees. */
const listProjectFiles = (projectRoot) =>
  splitPaths(git(projectRoot, "ls-files", "-z", "--cached", "--others", "--exclude-standard")).filter((file) => existsSync(path.join(projectRoot, file)));

/** On every remote branch, as last fetched, so a number taken on an open PR isn't used again. */
function listRemoteFiles(projectRoot) {
  const branches = git(projectRoot, "for-each-ref", "--format=%(refname)", "refs/remotes/origin").split("\n").filter(Boolean);
  return branches.flatMap((branch) => splitPaths(git(projectRoot, "ls-tree", "-r", "-z", "--name-only", branch)));
}

// Unlike existsSync, also true for a link to a file that doesn't exist.
const isTaken = (file) => lstatSync(file, { throwIfNoEntry: false }) !== undefined;

const titleOf = (text) => text.match(/^# \S+ (.+)$/m)?.[1].trim();

/**
 * Where each of the skill's files goes. A decision record takes the next number in
 * the project, unless the project already has one with its title.
 * @returns [{ source, target, exists, recordNumber }], recordNumber only for a new record
 */
export function planCopies(sourceRoot, projectRoot) {
  const projectRecords = listProjectFiles(projectRoot).filter((file) => DECISION_RECORD.test(file));
  const recordByTitle = new Map(projectRecords.map((file) => [titleOf(readFileSync(path.join(projectRoot, file), "utf8")), file]));
  const usedNumbers = [...projectRecords, ...listRemoteFiles(projectRoot)].map((file) => Number(file.match(DECISION_RECORD)?.[1] ?? 0));
  let highestNumber = usedNumbers.reduce((highest, number) => Math.max(highest, number), 0);

  return listFiles(sourceRoot).map((source) => {
    if (path.posix.dirname(source) !== DECISIONS_FOLDER) {
      const target = projectPathOf(source);
      return { source, target, exists: isTaken(path.join(projectRoot, target)) };
    }
    const existingRecord = recordByTitle.get(titleOf(readFileSync(path.join(sourceRoot, source), "utf8")));
    if (existingRecord) return { source, target: existingRecord, exists: true, isRecord: true };
    const recordNumber = String(++highestNumber).padStart(4, "0");
    // Here a record's name starts with its place in the order, such as 01-.
    const slug = path.posix.basename(source).replace(/^\d+-/, "");
    return { source, target: `${DECISIONS_FOLDER}/${recordNumber}-${slug}`, exists: false, isRecord: true, recordNumber };
  });
}

/** @returns { kind, folder, name } from "react-vite:apps/shop" */
export function parsePresetPart(text) {
  const [kind, folder = "", ...rest] = text.split(":");
  const name = folder.match(PART_FOLDER)?.[1];
  if (!PART_KINDS.includes(kind) || !name || rest.length) {
    throw new Error(`--typescript ${text}: expected ${SHARED_FOLDER}, or <kind>:<folder> with ${PART_KINDS.join(", ")} as the kind and a folder such as apps/shop or packages/prices`);
  }
  return { kind, folder, name };
}

/** Reads every --typescript option. The shared files are always copied, so "root" adds no part. A shared folder would mix two parts, and npm refuses two packages with one name. */
export function parsePresetParts(texts) {
  const parts = texts.filter((text) => text !== SHARED_FOLDER).map(parsePresetPart);
  const repeated = parts.find(({ name }, index) => parts.findIndex((part) => part.name === name) !== index);
  if (repeated) throw new Error(`--typescript: two parts are named "${repeated.name}"`);
  return parts;
}

/**
 * Where each of the TypeScript preset's files goes.
 * @param parts [{ kind, folder, name }]
 * @returns [{ source, target, exists, partName }], partName only for a part's own file
 */
export function planPresetCopies(presetRoot, projectRoot, parts) {
  const planFolder = (sourceFolder, targetFolder, partName) =>
    listFiles(presetRoot, sourceFolder).map((source) => {
      const target = path.posix.join(targetFolder, projectPathOf(path.posix.relative(sourceFolder, source)));
      return { source, target, partName, exists: isTaken(path.join(projectRoot, target)) };
    });
  return [...planFolder(SHARED_FOLDER, ""), ...parts.flatMap(({ kind, folder, name }) => planFolder(kind, folder, name))];
}

/**
 * @param options.replace paths in the project's scripts/ folder to overwrite
 * @param options.today YYYY-MM-DD, the date on new decision records
 * @param options.copies what to copy, if not the process files: see planPresetCopies
 * @returns { copied, replaced, skipped }, each a list of paths in the project
 */
export function copyFiles(sourceRoot, projectRoot, { replace = [], today, copies = planCopies(sourceRoot, projectRoot) }) {
  for (const file of replace) {
    const copy = copies.find(({ target }) => target === file);
    if (!copy) throw new Error(`--replace ${file}: the skill has no such file`);
    if (copy.isRecord) throw new Error(`--replace ${file}: an accepted decision record isn't rewritten`);
    if (!file.startsWith("scripts/")) throw new Error(`--replace ${file}: only files in scripts/ can be replaced. Read this one and extend it, so nothing the project wrote is lost`);
  }

  const result = { copied: [], replaced: [], skipped: [] };
  for (const { source, target, exists, recordNumber, partName } of copies) {
    if (exists && !replace.includes(target)) {
      result.skipped.push(target);
      continue;
    }
    const from = path.join(sourceRoot, source);
    const to = path.join(projectRoot, target);
    mkdirSync(path.dirname(to), { recursive: true });
    // Copying onto a link would overwrite the file it points to.
    if (exists) rmSync(to);
    if (recordNumber) {
      writeFileSync(to, readFileSync(from, "utf8").replaceAll("{{RECORD_NUMBER}}", recordNumber).replaceAll("{{SETUP_DATE}}", today));
    } else {
      copyFileSync(from, to); // keeps a script executable
      if (partName) writeFileSync(to, readFileSync(to, "utf8").replaceAll("{{PART_NAME}}", partName));
    }
    (exists ? result.replaced : result.copied).push(target);
  }
  return result;
}

/** @returns [{ file, line, gap }] in the project's copies of the skill's files */
export function findGaps(sourceRoot, projectRoot, copies = planCopies(sourceRoot, projectRoot)) {
  return copies
    .filter(({ exists }) => exists)
    .flatMap(({ target }) =>
      readFileSync(path.join(projectRoot, target), "utf8")
        .split("\n")
        .flatMap((text, index) => (text.match(GAP) ?? []).map((gap) => ({ file: target, line: index + 1, gap }))),
    );
}

/**
 * @returns the skill's files that the project doesn't have. Decision records are left
 * out, since an existing project can decline them.
 */
export const findUncopied = (sourceRoot, projectRoot, copies = planCopies(sourceRoot, projectRoot)) =>
  copies
    .filter(({ exists, isRecord }) => !exists && !isRecord)
    .map(({ target }) => target);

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

function fetchRemoteBranches(projectRoot) {
  // A new project may not have its remote yet.
  if (!git(projectRoot, "remote").split("\n").includes("origin")) return;
  try {
    git(projectRoot, "fetch", "--quiet", "--prune", "origin");
  } catch {
    console.error("warning: git fetch failed; counting the decision records on the remote branches as last fetched");
  }
}

/** Today in the local time zone, as YYYY-MM-DD. */
function getToday() {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, "0")).join("-");
}

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { replace: { type: "string", multiple: true }, "check-gaps": { type: "boolean" }, compare: { type: "boolean" }, typescript: { type: "string", multiple: true } },
  });
  const [projectRoot] = positionals;
  if (positionals.length !== 1 || !existsSync(projectRoot)) throw new Error("name one existing project folder");
  const printList = (title, lines) => lines.length && console.log(`${title}:\n${lines.map((line) => `  ${line}`).join("\n")}`);

  if (values.typescript && (values.compare || values.replace)) throw new Error("--typescript can't be used with --compare or --replace");
  const sourceRoot = values.typescript ? TYPESCRIPT_PRESET : PROJECT_FILES;
  const copies = values.typescript && planPresetCopies(sourceRoot, projectRoot, parsePresetParts(values.typescript));

  if (values["check-gaps"]) {
    const gaps = findGaps(sourceRoot, projectRoot, copies);
    printList("Gaps left to fill", gaps.map(({ file, line, gap }) => `${file}:${line}  ${gap}`));
    const uncopied = findUncopied(sourceRoot, projectRoot, copies);
    printList("Not copied yet", uncopied);
    if (gaps.length || uncopied.length) process.exitCode = 1;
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
  if (!values.typescript) fetchRemoteBranches(projectRoot);
  const { copied, replaced, skipped } = copyFiles(sourceRoot, projectRoot, { replace: values.replace, today: getToday(), copies });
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
