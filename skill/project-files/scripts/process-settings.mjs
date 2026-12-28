#!/usr/bin/env node
// Reads scripts/process-settings.json: what differs between projects, for all the
// other scripts. Anything it doesn't recognize is an error, so that a typo can't
// switch a check off.
//
// Usage: node scripts/process-settings.mjs --bug-task-number   (for shell scripts)
import "./require-node-version.mjs";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

export const SETTINGS_FILE = "scripts/process-settings.json";
/** Areas and CI jobs that every project has, so a part can't be named like them. */
const RESERVED_PART_NAMES = ["process", "process-checks", "secret-scan", "all-checks-passed"];
const PART_NAME = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === "string" && value.trim() !== "";
const isPathInsideRepo = (value) => isText(value) && value === path.posix.normalize(value) && !/^(?:\/|\.\.?(?:\/|$))|\/$/.test(value);

/**
 * @param settings the parsed JSON
 * @param repo { hasFolder(path), hasFile(path) }, with paths relative to the repo's root
 * @returns a message for each problem
 */
export function findSettingsProblems(settings, repo) {
  if (!isObject(settings)) return ["isn't a JSON object"];
  const problems = [];
  const reportUnknownKeys = (object, knownKeys, where) => {
    for (const key of Object.keys(object)) {
      if (!knownKeys.includes(key)) problems.push(`${where}unknown key "${key}"; use ${knownKeys.join(", ")}`);
    }
  };
  /** The entries that are objects; anything else in the list is reported. */
  const objectsIn = (list, where) => {
    if (!Array.isArray(list)) {
      problems.push(`${where} isn't a list`);
      return [];
    }
    return list.flatMap((entry, index) => {
      if (isObject(entry)) return [{ entry, where: `${where}[${index}]` }];
      problems.push(`${where}[${index}] isn't an object`);
      return [];
    });
  };
  const checkFile = (file, where) => {
    if (!isPathInsideRepo(file)) problems.push(`${where} isn't a path from the repo's root`);
    else if (!repo.hasFile(file)) problems.push(`${where}: the file ${file} doesn't exist`);
  };

  reportUnknownKeys(settings, ["bugTaskNumber", "parts", "docPathCheck"], "");
  if (!Number.isInteger(settings.bugTaskNumber) || settings.bugTaskNumber < 0) problems.push("bugTaskNumber isn't 0 or a higher whole number");

  const names = new Set();
  const folders = new Set();
  for (const { entry, where } of objectsIn(settings.parts, "parts")) {
    const { name, folder } = entry;
    reportUnknownKeys(entry, ["name", "folder"], `${where}: `);
    if (!isText(name) || !PART_NAME.test(name)) problems.push(`${where}: the name isn't lowercase words joined by hyphens`);
    else if (RESERVED_PART_NAMES.includes(name)) problems.push(`${where}: the name "${name}" is reserved`);
    else if (names.has(name)) problems.push(`${where}: the name "${name}" is used twice`);
    names.add(name);

    if (!isPathInsideRepo(folder)) problems.push(`${where}: the folder isn't a path from the repo's root, such as apps/shop`);
    else if (folders.has(folder)) problems.push(`${where}: the folder ${folder} is used twice`);
    else if (!repo.hasFolder(folder)) problems.push(`${where}: the folder ${folder} doesn't exist`);
    folders.add(folder);
  }

  const { docPathCheck = {} } = settings;
  if (!isObject(docPathCheck)) return [...problems, "docPathCheck isn't an object"];
  reportUnknownKeys(docPathCheck, ["extraFiles", "allowedMissingPaths"], "docPathCheck: ");
  const { extraFiles = [], allowedMissingPaths = [] } = docPathCheck;
  if (Array.isArray(extraFiles)) extraFiles.forEach((file, index) => checkFile(file, `docPathCheck.extraFiles[${index}]`));
  else problems.push("docPathCheck.extraFiles isn't a list");
  for (const { entry, where } of objectsIn(allowedMissingPaths, "docPathCheck.allowedMissingPaths")) {
    reportUnknownKeys(entry, ["file", "paths", "reason"], `${where}: `);
    checkFile(entry.file, `${where}.file`);
    if (!Array.isArray(entry.paths) || entry.paths.length === 0 || !entry.paths.every(isText)) problems.push(`${where}.paths isn't a list of paths`);
    if (!isText(entry.reason)) problems.push(`${where}: needs a reason`);
  }
  return problems;
}

/** @returns { bugTaskNumber, parts, docPathCheck: { extraFiles, allowedMissingPaths } }. Prints what's wrong and exits if the file can't be used. */
export function readProcessSettingsOrExit(repoRoot) {
  const exitWith = (message) => {
    console.error(message);
    process.exit(1);
  };
  const file = path.join(repoRoot, SETTINGS_FILE);
  if (!existsSync(file)) exitWith(`${SETTINGS_FILE} doesn't exist. The scripts in scripts/ need it to know the project's parts.`);

  let settings;
  try {
    settings = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    exitWith(`${SETTINGS_FILE} can't be read as JSON: ${error.message}`);
  }
  const statOf = (relativePath) => statSync(path.join(repoRoot, relativePath), { throwIfNoEntry: false });
  const problems = findSettingsProblems(settings, {
    hasFolder: (folder) => statOf(folder)?.isDirectory() ?? false,
    hasFile: (relativePath) => statOf(relativePath)?.isFile() ?? false,
  });
  if (problems.length) exitWith(`${SETTINGS_FILE} has problems:\n\n  ${problems.join("\n  ")}`);

  const { bugTaskNumber, parts, docPathCheck: { extraFiles = [], allowedMissingPaths = [] } = {} } = settings;
  return { bugTaskNumber, parts, docPathCheck: { extraFiles, allowedMissingPaths } };
}

/** Where a part's decision records are. */
export const decisionsFolderOf = (part) => `${part.folder}/decisions`;

function main() {
  const { values } = parseArgs({ options: { "bug-task-number": { type: "boolean" } } });
  if (!values["bug-task-number"]) {
    console.error("usage: node scripts/process-settings.mjs --bug-task-number");
    process.exitCode = 1;
    return;
  }
  console.log(readProcessSettingsOrExit(path.join(import.meta.dirname, "..")).bugTaskNumber);
}

if (import.meta.main) main();

// See § 71.
