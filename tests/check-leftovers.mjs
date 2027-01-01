#!/usr/bin/env node
// Checks that no file the skill copies into projects still holds something from the
// project it came from: a name, one of its folders, or a task number.
//
// Usage: node tests/check-leftovers.mjs   (exit 1 lists the leftovers)
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const COPIED_FOLDERS = ["skill/project-files", "skill/part-files", "skill/typescript"];

const LEFTOVERS = [
  { what: "a name from the original project", pattern: /\bpriori(?:engine)?\b|\bpriori_|\btempappname\b|\btendril\b/i },
  { what: "a folder of the original project", pattern: /\b(?:packages\/engine|apps\/api|apps\/web)\b/ },
  // "`SKILL.md` § 2" points to a section of a document, not to a task. Tests of the
  // task scripts need task numbers as examples.
  { what: "a task number", pattern: /(?<!\.md`? )§ ?\d/, isAllowedIn: (file) => file.endsWith(".test.mjs") },
];

/** @param files [{ file, text }] */
export function findLeftovers(files) {
  return files.flatMap(({ file, text }) =>
    [file, ...text.split("\n")].flatMap((line, index) =>
      LEFTOVERS.filter(({ pattern, isAllowedIn }) => pattern.test(line) && !isAllowedIn?.(file)).map(
        ({ what }) => `${index === 0 ? file : `${file}:${index}`}  ${what}${index === 0 ? " in the file's path" : `: ${line.trim()}`}`,
      ),
    ),
  );
}

function main() {
  const repoRoot = path.join(import.meta.dirname, "..");
  const files = COPIED_FOLDERS.flatMap((folder) => {
    try {
      return readdirSync(path.join(repoRoot, folder), { recursive: true, withFileTypes: true });
    } catch (error) {
      if (error.code === "ENOENT") return []; // not built yet
      throw error;
    }
  })
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name))
    .map((file) => ({ file: path.relative(repoRoot, file), text: readFileSync(file, "utf8") }));
  const leftovers = findLeftovers(files);
  if (files.length === 0) leftovers.push(`no files found in ${COPIED_FOLDERS.join(" or ")}`);

  if (leftovers.length === 0) {
    console.log(`${files.length} copied files hold nothing from the original project.`);
    return;
  }
  console.error(`The files copied into projects must make sense in any project:\n\n  ${leftovers.join("\n  ")}`);
  process.exitCode = 1;
}

if (import.meta.main) main();
