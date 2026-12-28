#!/usr/bin/env node
// Checks that every backticked file path in the agent docs exists, and that every
// "<file>.md § <Section>" pointer names a real heading, so moving or renaming
// either can't leave a stale reference. Pointers are also checked in the hooks,
// scripts, workflows and lint config.
//
// Usage: node scripts/check-doc-paths.mjs   (exit 1 lists the stale ones)
import "./require-node-version.mjs";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { decisionsFolderOf, readProcessSettingsOrExit } from "./process-settings.mjs";
import { CATEGORIES } from "./tasks/task-sections.mjs";

// A project adds its own in scripts/process-settings.json, as docPathCheck.extraFiles.
const CHECKED_DOCS = [
  /(^|\/)(AGENTS|CLAUDE)\.md$/,
  /(^|\/)guidelines\/.*\.md$/,
  /(^|\/)decisions\/.*\.md$/,
  /^tasks\/README\.md$/,
  /^\.claude\/skills\/.*\.md$/,
  /^\.github\/pull_request_template\.md$/,
];

// Files whose comments and messages point at a doc's section.
const CHECKED_FOR_SECTIONS_ONLY = [
  /^\.claude\/hooks\//,
  /^\.githooks\//,
  /^\.github\/workflows\/.*\.yml$/,
  /^scripts\/(?!.*\.test\.mjs$).*\.(mjs|sh)$/,
  /(^|\/)eslint\.config[^/]*\.js$/,
];

// Names a doc mentions on purpose although no such file is in the repo. Listed
// per doc, so the same name still counts as stale anywhere else. A project adds its
// own in scripts/process-settings.json, as docPathCheck.allowedMissingPaths.
const ALLOWED_MISSING_IN_EVERY_PROJECT = [
  // Written once several parts share something
  { file: "AGENTS.md", paths: ["ARCHITECTURE.md"] },
  // The agent's memory index, kept outside the repo
  { file: ".claude/skills/harness-review/SKILL.md", paths: ["MEMORY.md"] },
  { file: ".claude/skills/harness-review/context-size.md", paths: ["MEMORY.md"] },
];

// Listed by name so that mentions of one of these folders are still recognized
// as paths, and reported, after the folder itself is renamed or removed.
const KNOWN_TOP_LEVEL_DIRS = [".claude", ".githooks", ".github", "apps", "documentation", "guidelines", "packages", "scripts", "tasks"];

// Git doesn't keep an empty directory, so one of these is missing until it has its
// first file, and again once its last one is moved away (e.g. no open bugs).
const listDirsThatCanBeEmpty = (parts) => [
  ...[...CATEGORIES, "done"].map((directory) => `tasks/${directory}`),
  "documentation/decisions",
  "documentation/techDesign",
  ...parts.map(decisionsFolderOf),
];

// Every part has these, but a new part's guide names them before they're written.
// The commit hook and CI fail without them, so this check doesn't have to.
const PART_COMMANDS = ["check-fast.sh", "check-all.sh"];
const listPartCommands = (parts) => [...PART_COMMANDS, ...parts.flatMap(({ folder }) => PART_COMMANDS.map((command) => `${folder}/${command}`))];

const FILE_EXTENSIONS = [
  ...["md", "mdx", "txt", "json", "yml", "yaml", "toml", "xml", "sql", "sh"],
  ...["ts", "tsx", "js", "jsx", "mjs", "cjs", "vue", "svelte", "html", "css", "scss"],
  ...["py", "go", "rs", "java", "kt", "kts", "swift", "dart", "rb", "php", "cs", "c", "h", "cpp", "hpp", "ex", "exs", "gradle"],
];
const FILE_EXTENSION = new RegExp(String.raw`[^/]\.(?:${FILE_EXTENSIONS.join("|")})$`);
const LINE_REFERENCE_OR_ANCHOR = /((:\d+(-\d+)?)+|#.*)$/;
const PLACEHOLDER_OR_GLOB = /[<>{}*$~]/;

function listAllPaths(repoFiles, parts) {
  const allPaths = new Set([...repoFiles, ...listDirsThatCanBeEmpty(parts), ...listPartCommands(parts)]);
  for (const file of repoFiles) {
    for (let dir = path.posix.dirname(file); dir !== "."; dir = path.posix.dirname(dir)) allPaths.add(dir);
  }
  return allPaths;
}

/** The file paths in one line of Markdown, including those inside a backticked command. */
function extractPaths(line, topLevelDirs) {
  return [...line.matchAll(/`([^`]+)`/g)]
    .flatMap(([, code]) => code.split(/\s+/))
    .map((word) => word.replace(/^["'(@]+/, "").replace(/["'),;]+$/, "").replace(LINE_REFERENCE_OR_ANCHOR, ""))
    .filter((word) => !PLACEHOLDER_OR_GLOB.test(word) && !word.startsWith("/") && !word.includes("://"))
    .filter((word) => {
      const startsInTopLevelDir = word.includes("/") && topLevelDirs.has(word.split("/")[0]);
      return FILE_EXTENSION.test(word) || word.endsWith("/") || startsInTopLevelDir;
    });
}

/**
 * @param docs [{ file, text }]
 * @param repoFiles every file in the repo, relative to its root
 * @param settings as returned by readProcessSettingsOrExit
 */
export function findStalePaths(docs, repoFiles, { parts, docPathCheck }) {
  const allPaths = listAllPaths(repoFiles, parts);
  const topLevelDirs = new Set([
    ...KNOWN_TOP_LEVEL_DIRS,
    ...repoFiles.filter((file) => file.includes("/")).map((file) => file.split("/")[0]),
  ]);

  const pathExists = (docFile, mentionedPath) => {
    const target = mentionedPath.replace(/\/$/, "");
    if (allPaths.has(target)) return true;
    if (allPaths.has(path.posix.join(path.posix.dirname(docFile), target))) return true;
    // A path written from the repo root must match exactly; a shortened one
    // (`routes/tasks.ts`) may match the end of any real path.
    if (target.includes("/") && topLevelDirs.has(target.split("/")[0])) return false;
    return [...allPaths].some((candidate) => candidate.endsWith(`/${target}`));
  };

  return docs.flatMap(({ file, text }) => {
    const allowedMissing = [...ALLOWED_MISSING_IN_EVERY_PROJECT, ...docPathCheck.allowedMissingPaths]
      .filter((entry) => entry.file === file)
      .flatMap((entry) => entry.paths);
    let openFence = null;
    return text.split("\n").flatMap((line, index) => {
      if (openFence) {
        const closingFence = line.match(/^\s*(`{3,})\s*$/)?.[1];
        if (closingFence && closingFence.length >= openFence.length) openFence = null;
        return [];
      }
      // Backticks later on the line make it an inline code span, not a fence.
      openFence = line.match(/^\s*(`{3,})[^`]*$/)?.[1] ?? null;
      if (openFence) return [];
      return extractPaths(line, topLevelDirs)
        .filter((mentioned) => !allowedMissing.includes(mentioned) && !pathExists(file, mentioned))
        .map((mentioned) => ({ file, line: index + 1, path: mentioned }));
    });
  });
}

// Matches "`<file>.md` § <Section>", with or without backticks, also when the file is a link.
const SECTION_POINTER = /([\w./-]+\.md)`?(?:\]\([^)]*\))?`? § (?=([^\n]+))/g; // a lookahead, so a line's next pointer is found too

const headingsOf = (text) =>
  text
    .split("\n")
    .map((line) => line.match(/^#{1,6} (.+)$/)?.[1])
    .filter(Boolean)
    .map((heading) => heading.replace(/`/g, "").trim());

/** Whether the text after "§ " starts with one of the headings, or with a numbered heading's number. */
function startsWithHeading(textAfterSign, headings) {
  const pointer = textAfterSign.replace(/`/g, "");
  const number = pointer.match(/^\d+(?:\.\d+)*[a-z]?\b/)?.[0];
  if (number) return headings.some((heading) => heading.startsWith(`${number}.`) || heading.startsWith(`${number} `));
  return headings.some((heading) => {
    // "Server Structure (`apps/server`)" may be pointed at without its parenthesis.
    return [heading, heading.replace(/\s*\(.*\)$/, "")].some(
      (name) => pointer.startsWith(name) && !/^\w/.test(pointer.slice(name.length)),
    );
  });
}

/** The extra files that the check would skip silently: ignored by git, or written with other capitals than the real name. */
export const findUncheckedExtraFiles = (extraFiles, repoFiles) => extraFiles.filter((file) => !repoFiles.includes(file));

/** @param docs [{ file, text }], @param markdownFiles [{ file, text }] every Markdown file a pointer may name */
export function findStaleSections(docs, markdownFiles) {
  const headingsByFile = new Map(markdownFiles.map(({ file, text }) => [file, headingsOf(text)]));

  /** The headings of each file the pointer may mean: a shortened name (`lld.md`) can match several. */
  const candidateHeadings = (docFile, target) => {
    const exact = headingsByFile.get(target) ?? headingsByFile.get(path.posix.join(path.posix.dirname(docFile), target));
    if (exact) return [exact];
    if (target.includes("/") && KNOWN_TOP_LEVEL_DIRS.includes(target.split("/")[0])) return [];
    return [...headingsByFile].filter(([file]) => file.endsWith(`/${target}`)).map(([, headings]) => headings);
  };

  return docs.flatMap(({ file, text }) =>
    text.split("\n").flatMap((line, index) =>
      [...line.matchAll(SECTION_POINTER)]
        .filter(([, target, textAfterSign]) => !candidateHeadings(file, target).some((headings) => startsWithHeading(textAfterSign, headings)))
        .map(([, target, textAfterSign]) => ({ file, line: index + 1, path: `${target} § ${textAfterSign.slice(0, 40)}` })),
    ),
  );
}

function main() {
  process.chdir(path.join(import.meta.dirname, ".."));
  const settings = readProcessSettingsOrExit(".");
  // New files count before they're committed, and deleted ones stop counting.
  const repoFiles = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { encoding: "utf8" })
    .split("\0")
    .filter((file) => file && existsSync(file));
  const uncheckedFiles = findUncheckedExtraFiles(settings.docPathCheck.extraFiles, repoFiles);
  if (uncheckedFiles.length) {
    console.error(`docPathCheck.extraFiles in scripts/process-settings.json names files that git doesn't have under that exact name:\n\n  ${uncheckedFiles.join("\n  ")}`);
    process.exitCode = 1;
    return;
  }
  const readMatching = (patterns, extraFiles = []) =>
    repoFiles
      .filter((file) => extraFiles.includes(file) || patterns.some((pattern) => pattern.test(file)))
      .map((file) => ({ file, text: readFileSync(file, "utf8") }));
  const docs = readMatching(CHECKED_DOCS, settings.docPathCheck.extraFiles);

  const stalePaths = [
    ...findStalePaths(docs, repoFiles, settings),
    ...findStaleSections([...docs, ...readMatching(CHECKED_FOR_SECTIONS_ONLY)], readMatching([/\.md$/])),
  ];
  if (stalePaths.length === 0) {
    console.log(`Every path and section in ${docs.length} agent docs exists.`);
    return;
  }
  console.error("These files mention paths or sections that don't exist:\n");
  for (const stale of stalePaths) console.error(`  ${stale.file}:${stale.line}  ${stale.path}`);
  console.error("\nFix the path or section, or, if a path is missing on purpose, add it to docPathCheck.allowedMissingPaths in scripts/process-settings.json.");
  process.exitCode = 1;
}

if (import.meta.main) main();
