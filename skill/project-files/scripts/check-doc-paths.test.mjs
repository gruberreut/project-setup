import assert from "node:assert/strict";
import { test } from "node:test";
import { findStalePaths, findStaleSections, findUncheckedExtraFiles } from "./check-doc-paths.mjs";

const SETTINGS = {
  parts: [{ name: "orders", folder: "apps/orders" }],
  docPathCheck: { extraFiles: [], allowedMissingPaths: [{ file: "guidelines/NAMING.md", paths: ["PascalCase.ts"], reason: "Example of a pattern" }] },
};
const REPO_FILES = [
  "CLAUDE.md",
  "apps/orders/CLAUDE.md",
  "apps/orders/src/routes/tasks.ts",
  "scripts/next-number.sh",
];

const stalePathsIn = (text, file = "CLAUDE.md") =>
  findStalePaths([{ file, text }], REPO_FILES, SETTINGS).map((stale) => stale.path);

test("accepts full, doc-relative and shortened paths that exist", () => {
  assert.deepEqual(stalePathsIn("`apps/orders/src/routes/tasks.ts` `apps/orders/` `routes/tasks.ts` `routes/` `tasks.ts`"), []);
  assert.deepEqual(stalePathsIn("`src/routes/tasks.ts`", "apps/orders/CLAUDE.md"), []);
});

test("reports a missing path with its file and line", () => {
  assert.deepEqual(findStalePaths([{ file: "CLAUDE.md", text: "first\nsee `apps/orders/gone.ts`" }], REPO_FILES, SETTINGS), [
    { file: "CLAUDE.md", line: 2, path: "apps/orders/gone.ts" },
  ]);
  assert.deepEqual(stalePathsIn("`gone.ts` `gone/` `apps/gone`"), ["gone.ts", "gone/", "apps/gone"]);
});

test("accepts a part's two commands before they're written, but not in a folder that isn't a part", () => {
  assert.deepEqual(stalePathsIn("`check-all.sh` `apps/orders/check-fast.sh` `apps/shop/check-all.sh`"), ["apps/shop/check-all.sh"]);
});

test("recognizes source files of any common stack", () => {
  const paths = ["src/gone.py", "gone.go", "gone.rs", "App/Gone.swift", "gone.kt", "pyproject.toml"];
  assert.deepEqual(stalePathsIn(paths.map((file) => `\`${file}\``).join(" ")), paths);
});

test("finds extra files that git doesn't have under that exact name", () => {
  assert.deepEqual(findUncheckedExtraFiles(["CLAUDE.md", "Claude.md", "ignored.md"], REPO_FILES), ["Claude.md", "ignored.md"]);
});

test("a path from the repo root must match exactly, not just the end of another path", () => {
  const repoFiles = [...REPO_FILES, "packages/apps/moved.ts"];
  assert.equal(findStalePaths([{ file: "CLAUDE.md", text: "`apps/moved.ts`" }], repoFiles, SETTINGS).length, 1);
});

test("a shortened path matches whole folder and file names only", () => {
  assert.deepEqual(stalePathsIn("`asks.ts`"), ["asks.ts"]);
});

test("checks paths inside commands, imports and line references", () => {
  assert.deepEqual(stalePathsIn("`scripts/next-number.sh section` `@CLAUDE.md` `tasks.ts:12`"), []);
  assert.deepEqual(stalePathsIn("`scripts/gone.sh section` `@GONE.md` `gone.ts:12`"), ["scripts/gone.sh", "GONE.md", "gone.ts"]);
});

test("ignores placeholders, globs, git refs, routes, packages and fenced blocks", () => {
  assert.deepEqual(
    stalePathsIn("`apps/<name>.ts` `{Name}Page.tsx` `docs/*.md` `origin/main..HEAD` `GET /openapi.yaml` `@tanstack/react-query` `try/catch` `.tsx`"),
    [],
  );
  assert.deepEqual(stalePathsIn("```\n`gone.ts`\n```"), []);
});

test("ignores a name that is missing on purpose only in the doc it's listed for", () => {
  assert.deepEqual(stalePathsIn("`PascalCase.ts`", "guidelines/NAMING.md"), []);
  assert.deepEqual(stalePathsIn("`PascalCase.ts`", "CLAUDE.md"), ["PascalCase.ts"]);
});

test("reports a path without an extension after its top-level folder is gone", () => {
  assert.deepEqual(stalePathsIn("`packages/pricing`"), ["packages/pricing"]);
});

test("strips line ranges, columns and anchors before checking", () => {
  assert.deepEqual(stalePathsIn("`scripts/next-number.sh:12-20` `tasks.ts:12:3` `CLAUDE.md#commands`"), []);
  assert.deepEqual(stalePathsIn("`gone.ts:12-20` `gone.ts:12:3` `GONE.md#commands`"), ["gone.ts", "gone.ts", "GONE.md"]);
});

test("only a real fence hides the lines after it", () => {
  assert.deepEqual(stalePathsIn("```npm ci``` installs everything\n`gone.ts`"), ["gone.ts"]);
  assert.deepEqual(stalePathsIn("````md\n```\n`inside.ts`\n```\n````\n`gone.ts`"), ["gone.ts"]);
});

test("accepts a task or decisions directory when it's empty, but not a missing file in it", () => {
  assert.deepEqual(stalePathsIn("`tasks/bug/` `tasks/bugs/` `tasks/bug/gone.md`"), ["tasks/bugs/", "tasks/bug/gone.md"]);
  assert.deepEqual(stalePathsIn("`tasks/done/` `apps/orders/decisions/` `apps/shop/decisions/`"), ["apps/shop/decisions/"]);
});

const MARKDOWN_FILES = [
  { file: "AGENTS.md", text: "# Rules\n## Task Tracking\n## Server Layer (`apps/orders`)" },
  { file: "apps/shop/guidelines/STORE.md", text: "## 8. API contract" },
];
const staleSectionsIn = (text, file = "CLAUDE.md") => findStaleSections([{ file, text }], MARKDOWN_FILES).map((stale) => stale.path);

test("accepts a pointer to a real section, by name, number or link", () => {
  assert.deepEqual(staleSectionsIn("see `AGENTS.md` § Task Tracking. Also AGENTS.md § Server Layer \u203a Types"), []);
  assert.deepEqual(staleSectionsIn("[`STORE.md`](../shop/guidelines/STORE.md) § 8: a contract", "apps/shop/guidelines/OTHER.md"), []);
});

test("reports a pointer to a section the file doesn't have", () => {
  assert.deepEqual(staleSectionsIn("`AGENTS.md` § Branches"), ["AGENTS.md § Branches"]);
  assert.deepEqual(staleSectionsIn("`AGENTS.md` § Task Trackings"), ["AGENTS.md § Task Trackings"]);
  assert.deepEqual(staleSectionsIn("`apps/shop/guidelines/STORE.md` § 9"), ["apps/shop/guidelines/STORE.md § 9"]);
});

test("checks every pointer on a line", () => {
  assert.deepEqual(staleSectionsIn("`AGENTS.md` § Task Tracking and `AGENTS.md` § Nope"), ["AGENTS.md § Nope"]);
});

test("checks a pointer that shortens the file's path, and reports one to a missing file", () => {
  assert.deepEqual(staleSectionsIn("`STORE.md` § 8, `STORE.md` § 99"), ["STORE.md § 99"]);
  assert.deepEqual(staleSectionsIn("# see tasks/README.md § Rules", "scripts/tasks/x.mjs"), ["tasks/README.md § Rules"]);
});
