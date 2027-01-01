#!/usr/bin/env node
// Builds a small project from the files the skill copies, with a TypeScript part of
// each kind, and runs its checks and git hooks. Catches a file that works alone but not
// with the others. Needs Gitleaks, and the npm registry: like a real setup, it installs
// the newest versions that the preset allows.
//
// Usage: node tests/check-sample-project.mjs [--keep]
//   --keep  don't delete the project, and print where it is
import assert from "node:assert/strict";
import { execFile, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify, stripVTControlCharacters } from "node:util";

const PARTS = [
  { name: "shop", folder: "apps/shop", kind: "react-vite" },
  { name: "orders", folder: "apps/orders", kind: "server" },
  { name: "prices", folder: "packages/prices", kind: "library" },
];
const CI_JOB = readFileSync(path.join(import.meta.dirname, "../skill/typescript/ci-job.yml"), "utf8").trimEnd();
const COPY_FILES = path.join(import.meta.dirname, "../skill/scripts/copy-files.mjs");
/** What the agent would write into the gaps. */
const GAP_VALUES = {
  PROJECT_NAME: "Corner Shop",
  PROJECT_DESCRIPTION: "an app that takes orders for a small shop.",
  PART_ROWS: "| (none yet) | The application's parts | – |",
  COMMANDS: "scripts/next-number.sh section   # the next free task number",
  HOW_TO_TRY_THE_APP: "There's nothing to run yet.",
  BUG_TASK_NUMBER: "0",
  PART_JOBS: PARTS.map(({ name, folder }) => CI_JOB.replaceAll("{{PART_NAME}}", name).replaceAll("{{PART_FOLDER}}", folder)).join("\n\n"),
  PART_JOB_NAMES: PARTS.map(({ name }) => name).join(", "),
  PACKAGE_NAME: "corner-shop",
  BASELINE_ROW: "| 2027-01-15 | baseline | 50 | 900 | 0 | 950 | 150 |",
};

const GIT_ENV = {
  ...process.env,
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_SYSTEM: "/dev/null",
  ...{ GIT_AUTHOR_NAME: "Test", GIT_AUTHOR_EMAIL: "test@example.com", GIT_COMMITTER_NAME: "Test", GIT_COMMITTER_EMAIL: "test@example.com" },
};
const TYPESCRIPT_OPTIONS = PARTS.flatMap(({ kind, folder }) => ["--typescript", `${kind}:${folder}`]);

const TEST_IMPORT = 'import { expect, test } from "vitest";\n\n';
/** Each is caught by one tool only, so a tool that stopped working can't hide behind another. */
const MISTAKES_IN_ANY_PART = [
  { what: "formatting", file: "src/mistake.ts", text: "export const a  = 1;\n", caughtBy: /\[warn\] \S*src\/mistake\.ts/ },
  { what: "a lint rule", file: "src/mistake.ts", text: "export const a = 1;\ndebugger;\n", caughtBy: /no-debugger/ },
  { what: "a type-aware lint rule", file: "src/mistake.mts", text: "export function start() {\n  Promise.resolve();\n}\n", caughtBy: /no-floating-promises/ },
  { what: "a lint warning", file: "src/mistake.ts", text: "// eslint-disable-next-line no-debugger\nexport const a = 1;\n", caughtBy: /Unused eslint-disable directive/ },
  { what: "a type", file: "src/mistake.ts", text: 'export const a: number = "1";\n', caughtBy: /src\/mistake\.ts.*TS2322/ },
  { what: "a type in a test", file: "src/mistake.test.ts", text: `${TEST_IMPORT}const a: number = "1";\ntest("a", () => expect(a).toBe("1"));\n`, caughtBy: /src\/mistake\.test\.ts.*TS2322/ },
  { what: "a failing test", file: "src/mistake.spec.ts", text: `${TEST_IMPORT}test("adds", () => expect(1 + 1).toBe(3));\n`, caughtBy: /FAIL +src\/mistake\.spec\.ts/, onlyInCheckAll: true },
];
/**
 * Mistakes that the checks of the rule files find. Each is in a file of its own, and the linters
 * report by file, so one run of check-fast.sh shows them all.
 */
const RULE_FILE_MISTAKES = [
  { file: "src/logic/usesNode.ts", text: 'import { hostname } from "node:os";\n\nexport const name = () => hostname();\n', caughtBy: /Don't import 'node:os' here/ },
  { file: "src/logic/usesNodeWithoutPrefix.ts", text: 'import { hostname } from "os";\n\nexport const name = () => hostname();\n', caughtBy: /Don't import 'os' here/ },
  { file: "src/logic/leavesFolder.ts", text: 'import { a } from "../other.ts";\n\nexport const b = a;\n', caughtBy: /Don't import '\.\.\/other\.ts' here/ },
  { file: "src/logic/tax/leavesFolder.ts", text: 'import { a } from "../../other.ts";\n\nexport const b = a;\n', caughtBy: /Don't import '\.\.\/\.\.\/other\.ts' here/ },
  { file: "src/logic/tax/rates/leavesFolder.ts", text: 'import { a } from "../../../other.ts";\n\nexport const b = a;\n', caughtBy: /Don't import '\.\.\/\.\.\/\.\.\/other\.ts' here/ },
  { file: "src/logic/loadsFromOutside.ts", text: 'export const load = () => import("../other.ts");\n', caughtBy: /Don't import '\.\.\/other\.ts' here/ },
  { file: "src/logic/loadsNode.ts", text: "export const load = () => import(`node:os`);\n", caughtBy: /Don't import 'node:os' here/ },
  { file: "src/logic/sendsData.ts", text: 'export const load = () => fetch("/orders");\n', caughtBy: /no-restricted-globals/ },
  { file: "src/logic/runsFileForType.ts", text: 'import { type Currency } from "../other.ts";\n\nexport const show = (currency: Currency) => currency;\n', caughtBy: /Don't import '\.\.\/other\.ts' here/ },
  { file: "src/logic/sendsThroughGlobal.ts", text: 'export const load = () => globalThis.fetch("/orders");\n', caughtBy: /'globalThis'.*no-restricted-globals/ },
  { file: "src/logic/sendsRequest.ts", text: "export const load = () => new XMLHttpRequest();\n", caughtBy: /'XMLHttpRequest'.*no-restricted-globals/ },
  { file: "src/logic/opensDatabase.ts", text: 'export const load = () => indexedDB.open("orders");\n', caughtBy: /'indexedDB'.*no-restricted-globals/ },
  { file: "src/reExports.ts", text: 'export { a } from "./other.ts";\n', caughtBy: /no-restricted-syntax/ },
  { file: "src/reExportsAll.ts", text: 'export * from "./other.ts";\n', caughtBy: /no-restricted-syntax/ },
  { file: "src/exportsImportedName.ts", text: 'import { a } from "./other.ts";\n\nexport { a };\n', caughtBy: /no-restricted-syntax/ },
];
const RULE_FILE_MISTAKES_IN_REACT = [
  { file: "src/logic/usesReact.ts", text: 'import { createElement } from "react";\n\nexport const title = () => createElement("h1");\n', caughtBy: /Don't import 'react' here/ },
  { file: "src/components/UsesFeature.tsx", text: 'import { Cart } from "../features/cart/Cart.tsx";\n\nexport function UsesFeature() {\n  return <Cart />;\n}\n', caughtBy: /Don't import '\S*Cart\.tsx' here/ },
  { file: "src/components/UsesEntity.tsx", text: 'import { Order } from "../entities/Order.tsx";\n\nexport function UsesEntity() {\n  return <Order />;\n}\n', caughtBy: /Don't import '\S*Order\.tsx' here/ },
  {
    file: "src/components/LoadsFeature.tsx",
    text: 'import { lazy } from "react";\n\nconst Cart = lazy(async () => ({\n  default: (await import("../features/cart/Cart.tsx")).Cart,\n}));\n\nexport function LoadsFeature() {\n  return <Cart />;\n}\n',
    caughtBy: /Don't import '\S*Cart\.tsx' here/,
  },
  { file: "src/entities/UsesFeature.tsx", text: 'import { Cart } from "../features/cart/Cart.tsx";\n\nexport function UsesFeature() {\n  return <Cart />;\n}\n', caughtBy: /Don't import '\S*Cart\.tsx' here/ },
  { file: "src/features/orders/UsesCart.tsx", text: 'import { Cart } from "../cart/Cart.tsx";\n\nexport function UsesCart() {\n  return <Cart />;\n}\n', caughtBy: /Don't import '\S*Cart\.tsx' here/ },
  { file: "src/ComponentReExport.tsx", text: 'export { App } from "./App.tsx";\n', caughtBy: /no-restricted-syntax/ },
  { file: "src/InlineStyle.tsx", text: "export function InlineStyle() {\n  return <p style={{ margin: 0 }}>Hello</p>;\n}\n", caughtBy: /no-restricted-syntax/ },
  { file: "src/NegativeStyle.tsx", text: "export function NegativeStyle() {\n  return <p style={{ margin: -4 }}>Hello</p>;\n}\n", caughtBy: /no-restricted-syntax/ },
  { file: "src/TemplateStyle.tsx", text: "export function TemplateStyle() {\n  return <p style={{ margin: `4px` }}>Hello</p>;\n}\n", caughtBy: /no-restricted-syntax/ },
  {
    file: "src/CastStyle.tsx",
    text: 'import type { CSSProperties } from "react";\n\nexport function CastStyle() {\n  return <p style={{ "--gap": 4 } as CSSProperties}>Hello</p>;\n}\n',
    caughtBy: /no-restricted-syntax/,
  },
  { file: "src/hexColor.css", text: "a {\n  color: #123456;\n}\n", caughtBy: /color-no-hex/ },
  { file: "src/namedColor.css", text: "a {\n  color: red;\n}\n", caughtBy: /color-named/ },
  { file: "src/colorFunction.css", text: "a {\n  color: rgb(0 0 0);\n}\n", caughtBy: /function-disallowed-list/ },
  { file: "src/rawToken.css", text: "a {\n  color: var(--raw-white);\n}\n", caughtBy: /declaration-property-value-disallowed-list/ },
];
const MISTAKES_IN_A_REACT_PART = [
  {
    what: "a React hook",
    file: "src/Mistake.tsx",
    text: 'import { useState } from "react";\n\nexport function Mistake({ on }: { on: boolean }) {\n  if (on) useState(1);\n  return null;\n}\n',
    caughtBy: /react-hooks\/rules-of-hooks/,
  },
  { what: "a file that can't be refreshed", file: "src/Mistake.tsx", text: "export const limit = () => 1;\n\nexport function Mistake() {\n  return <p>{limit()}</p>;\n}\n", caughtBy: /react-refresh\/only-export-components/ },
  { what: "browser code that uses Node", file: "src/mistake.ts", text: "export const platform = process.platform;\n", caughtBy: /src\/mistake\.ts.*TS2591/ },
  { what: "the Vite configuration", file: "vite.config.ts", text: 'export const port: number = "1";\n', caughtBy: /vite\.config\.ts.*TS2322/ },
  { what: "CSS", file: "src/mistake.css", text: "a {\n  colr: red;\n}\n", caughtBy: /property-no-unknown/ },
  { what: "the build", file: "index.html", text: '<script type="module" src="/src/gone.tsx"></script>\n', caughtBy: /gone\.tsx/, onlyInCheckAll: true },
];
/** What a library's check-fast.sh adds when the type check of its code fails. */
const LIBRARY_ADVICE = /If TypeScript can't find a name.*tsconfig\.src\.json/;
const MISTAKES_IN_A_LIBRARY = [
  { what: "a global that Node and browsers share", file: "src/mistake.ts", text: 'console.log("hello");\n', caughtBy: /src\/mistake\.ts.*TS2584.*'console'/ },
  { what: "a Node global", file: "src/mistake.ts", text: "export const platform = process.platform;\n", caughtBy: /src\/mistake\.ts.*TS2591.*'process'/ },
  { what: "a Node import", file: "src/mistake.ts", text: 'export { readFileSync } from "node:fs";\n', caughtBy: /src\/mistake\.ts.*TS2591.*'node:fs'/ },
  { what: "a Node import without its prefix", file: "src/mistake.ts", text: 'export { readFileSync } from "fs";\n', caughtBy: /src\/mistake\.ts.*TS2591.*'fs'/ },
  { what: "a browser global", file: "src/mistake.ts", text: "export const title = () => document.title;\n", caughtBy: /src\/mistake\.ts.*TS2584.*'document'/ },
].map((mistake) => ({ ...mistake, advice: LIBRARY_ADVICE }));

const root = mkdtempSync(path.join(tmpdir(), "sample-project-"));
const project = path.join(root, "project");
mkdirSync(project);
const at = (file) => path.join(project, file);

function run(command, args, { shouldFail = false } = {}) {
  const { status, stdout, stderr } = spawnSync(command, args, { cwd: project, env: GIT_ENV, encoding: "utf8" });
  const output = `${stdout}${stderr}`;
  assert.equal(status !== 0, shouldFail, `${command} ${args.join(" ")} ${shouldFail ? "should have failed" : "failed"}:\n${output}`);
  return output;
}

function fillGaps(options = []) {
  const gapLines = run("node", [COPY_FILES, project, "--check-gaps", ...options], { shouldFail: true });
  const files = new Set([...gapLines.matchAll(/^ {2}(.+):\d+ {2}\{\{/gm)].map(([, file]) => file));
  for (const file of files) {
    const text = readFileSync(at(file), "utf8").replace(/\{\{([A-Z_]+)\}\}/g, (gap, name) => GAP_VALUES[name] ?? gap);
    writeFileSync(at(file), text);
  }
  run("node", [COPY_FILES, project, "--check-gaps", ...options]);
}

/** Runs one of a part's two commands without waiting for it, so that the parts can be checked side by side. */
async function runPartCheck({ folder }, command) {
  try {
    const { stdout, stderr } = await promisify(execFile)(at(`${folder}/${command}`), { env: GIT_ENV });
    return { passed: true, output: `${stdout}${stderr}` };
  } catch (error) {
    if (typeof error.code !== "number") throw error; // it never ran
    return { passed: false, output: `${error.stdout}${error.stderr}` };
  }
}

async function checkPart(part, mistakes) {
  const { passed, output } = await runPartCheck(part, "check-all.sh");
  assert.ok(passed, `${part.folder}/check-all.sh failed:\n${output}`);
  assert.doesNotMatch(output, LIBRARY_ADVICE);

  for (const { what, file, text, caughtBy, advice, onlyInCheckAll } of mistakes) {
    const target = at(`${part.folder}/${file}`);
    const original = existsSync(target) ? readFileSync(target, "utf8") : null;
    writeFileSync(target, text);
    // check-all.sh stops at the first command that fails, so its later ones are only reached when the fast checks pass.
    const { passed, output } = await runPartCheck(part, onlyInCheckAll ? "check-all.sh" : "check-fast.sh");
    assert.ok(!passed, `${part.folder}: the mistake in ${what} wasn't caught`);
    assert.match(stripVTControlCharacters(output), caughtBy, `${part.folder}: the mistake in ${what}`);
    if (advice) assert.match(output, advice, `${part.folder}: the advice for the mistake in ${what}`);
    if (original === null) rmSync(target);
    else writeFileSync(target, original);
  }
}

/** What the linters say about one file: its path on a line, then its problems, indented. */
const findingsFor = (output, file) =>
  stripVTControlCharacters(output)
    .split(/^(?=\S)/m)
    .filter((block) => block.split("\n", 1)[0].endsWith(file))
    .join("");

async function checkRuleFileMistakes(part, mistakes) {
  writeFiles(part.folder, Object.fromEntries(mistakes.map(({ file, text }) => [file, text])));
  const { passed, output } = await runPartCheck(part, "check-fast.sh");
  assert.ok(!passed, `${part.folder}: the mistakes against the rule files weren't caught`);
  for (const { file, caughtBy } of mistakes) assert.match(findingsFor(output, file), caughtBy, `${part.folder}: the mistake in ${file}`);
  for (const { file } of mistakes) rmSync(at(`${part.folder}/${file}`));
}

// Made here, so that no key is ever in this repo.
const fakeKey = `ghp_${randomBytes(18).toString("hex")}`;

/** Tries to commit a new file, and expects the commit hook to block it. */
function assertCommitBlocked(file, text, reason) {
  writeFileSync(at(file), text);
  run("git", ["add", "--all"]);
  assert.match(run("git", ["commit", "-m", "Mistake"], { shouldFail: true }), reason);
  run("git", ["rm", "--quiet", "--force", file]);
}

function checkHooks() {
  assert.match(run("scripts/setup.sh", []), /hooks are on/);
  run("git", ["add", "--all"]);
  run("git", ["commit", "--quiet", "-m", "Set up the project"]);
  run("git", ["init", "--quiet", "--bare", path.join(root, "remote")]);
  run("git", ["remote", "add", "origin", path.join(root, "remote")]);
  assert.match(run("git", ["push", "origin", "main"], { shouldFail: true }), /only through a PR/);
  run("git", ["push", "--quiet", "--no-verify", "origin", "main"]);
  run("node", [".claude/skills/harness-review/is-review-due.mjs"]); // fails if it can't read the row or the history

  assertCommitBlocked("apps/shop/config.txt", `token = "${fakeKey}"\n`, /RuleID: +github-pat[^]*found a secret/);
  // Settings that hide the key from Gitleaks unless the hook turns them off.
  run("git", ["config", "color.ui", "always"]);
  assertCommitBlocked("apps/shop/config.txt", `token = "${fakeKey}"\n`, /found a secret/);
  run("git", ["config", "--unset", "color.ui"]);
  writeFileSync(at(".gitattributes"), "*.txt -diff\n");
  assertCommitBlocked("apps/shop/config.txt", `token = "${fakeKey}"\n`, /found a secret/);
  run("git", ["rm", "--quiet", "--force", ".gitattributes"]);
  // A NUL byte makes git take the file for binary.
  assertCommitBlocked("apps/shop/config.txt", `\0\ntoken = "${fakeKey}"\n`, /found a secret/);

  assertCommitBlocked("apps/shop/src/mistake.ts", 'export const a: number = "1";\n', /TS2322[^]*Commit blocked[^]*apps\/shop\/check-fast\.sh/);
  assertCommitBlocked("guidelines/EXTRA.md", "See `guidelines/GONE.md`.\n", /GONE\.md[^]*Commit blocked[^]*scripts\/check-process\.sh/);

  run("git", ["switch", "--quiet", "-c", "cart"]);
  writeFileSync(at("apps/shop/cart.txt"), "The cart\n");
  run("git", ["add", "--all"]);
  run("git", ["commit", "--quiet", "-m", "Add the cart"]);
  assert.match(run("git", ["push", "origin", "cart"], { shouldFail: true }), /isn't named <type>/);
  run("git", ["branch", "-m", "feat/cart"]);
  assert.match(run("git", ["push", "origin", "feat/cart"], { shouldFail: true }), /change no task file/);
  run("git", ["commit", "--quiet", "--allow-empty", "-m", "Tasks: none — only a sample"]);
  run("git", ["push", "--quiet", "origin", "feat/cart"]);
}

/** What the checks of the rule files have to let through. */
const ALLOWED_CODE = {
  "src/other.ts": "export type Currency = string;\nexport const a = 1;\n",
  "src/logic/total.ts": 'import type { Currency } from "../other.ts";\n\nexport const format = (amount: number, currency: Currency) =>\n  `${amount.toFixed(2)} ${currency}`;\n',
  "src/logic/tax/tax.ts": 'import { format } from "../total.ts";\n\nexport const showTax = (amount: number) => format(amount / 5, "EUR");\n',
  "src/logic/tax/rates/rate.ts": 'import { format } from "../../total.ts";\n\nexport const showRate = (rate: number) => format(rate, "%");\nexport const loadTax = () => import("../tax.ts");\n',
};
const ALLOWED_REACT_CODE = {
  "src/entities/Order.tsx": "export function Order() {\n  return <p>Order 1</p>;\n}\n",
  "src/features/cart/Cart.tsx": 'import { Bar } from "../../components/Bar.tsx";\nimport { showTax } from "../../logic/tax/tax.ts";\n\nexport function Cart() {\n  return <Bar width={showTax(10).length} />;\n}\n',
  "src/components/Bar.tsx": "export function Bar({ width }: { width: number }) {\n  return <p style={{ width }}>{width}</p>;\n}\n",
  // The value is calculated, though the call holds a fixed one.
  "src/components/Price.tsx": 'export function Price({ digits }: { digits: number }) {\n  const pad = (options: { digits: number; min: number }) =>\n    Math.max(options.digits, options.min);\n  return <p style={{ width: pad({ digits, min: 4 }) }}>{digits}</p>;\n}\n',
  "src/features/cart/list/CartPage.tsx": 'import { Cart } from "../Cart.tsx";\n\nexport function CartPage() {\n  return <Cart />;\n}\n',
  "src/features/orders/Orders.tsx": 'import { lazy } from "react";\n\nconst Bar = lazy(async () => ({\n  default: (await import("../../components/Bar.tsx")).Bar,\n}));\n\nexport function Orders() {\n  return <Bar width={10} />;\n}\n',
};

function writeFiles(folder, files) {
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(path.dirname(at(`${folder}/${file}`)), { recursive: true });
    writeFileSync(at(`${folder}/${file}`), text);
  }
}

async function checkParts() {
  for (const { folder, kind } of PARTS) writeFiles(folder, { ...ALLOWED_CODE, ...(kind === "react-vite" && ALLOWED_REACT_CODE) });
  // A library's tests may use Node, and its code still may not.
  const library = PARTS.find(({ kind }) => kind === "library");
  writeFileSync(at(`${library.folder}/src/usesNode.test.ts`), `import { existsSync } from "node:fs";\n${TEST_IMPORT}test("runs in Node", () => expect(existsSync(process.cwd())).toBe(true));\n`);

  // The declaration that the library's configuration gives as an example has to pass its checks.
  const [, declaration] = readFileSync(at(`${library.folder}/tsconfig.src.json`), "utf8").match(/^ *\/\/ +(declare const .*)$/m);
  writeFileSync(at(`${library.folder}/src/sayHello.ts`), `${declaration}\n\nexport function sayHello() {\n  console.log("hello");\n}\n`);

  // A copy next to the web part uses the same packages, so both lists of mistakes run at once.
  const webPart = PARTS.find(({ kind }) => kind === "react-vite");
  const webPartCopy = { ...webPart, folder: `${webPart.folder}-copy` };
  cpSync(at(webPart.folder), at(webPartCopy.folder), { recursive: true });
  await Promise.all([
    ...PARTS.map((part) => checkPart(part, part.kind === "library" ? [...MISTAKES_IN_ANY_PART, ...MISTAKES_IN_A_LIBRARY] : MISTAKES_IN_ANY_PART)),
    checkPart(webPartCopy, MISTAKES_IN_A_REACT_PART),
  ]);
  rmSync(at(webPartCopy.folder), { recursive: true });
  await Promise.all(PARTS.map((part) => checkRuleFileMistakes(part, part.kind === "react-vite" ? [...RULE_FILE_MISTAKES, ...RULE_FILE_MISTAKES_IN_REACT] : RULE_FILE_MISTAKES)));
}

/** What CI's secret-scan job runs. Each secret is on a branch of its own, so the scan can't find it through another one. */
function checkHistoryScan() {
  const scan = (options) => run("scripts/scan-for-secrets.sh", ["--history"], options);
  const commitSkippingHooks = () => {
    run("git", ["add", "--all"]);
    run("git", ["commit", "--quiet", "--no-verify", "-m", "Change"]);
  };
  const secret = `token = "${fakeKey}"\n`;
  scan();

  run("git", ["switch", "--quiet", "-c", "deleted-later"]);
  writeFileSync(at("apps/shop/config.txt"), secret);
  commitSkippingHooks();
  run("git", ["rm", "--quiet", "apps/shop/config.txt"]);
  commitSkippingHooks();
  const [, fingerprint] = scan({ shouldFail: true }).match(/^Fingerprint: (.*)$/m);
  writeFileSync(at(".gitleaksignore"), `${fingerprint}\n`);
  scan();
  rmSync(at(".gitleaksignore"));

  // The message's advice has to hold after a squash merge too.
  run("git", ["switch", "--quiet", "-c", "false-alarm", "main"]);
  writeFileSync(at("apps/shop/config.txt"), secret);
  writeFileSync(at(".gitleaksignore"), `${fingerprint.replace(/^[^:]+:/, "")}\n`);
  commitSkippingHooks();
  scan();
  run("git", ["switch", "--quiet", "-c", "squashed", "main"]);
  run("git", ["merge", "--quiet", "--squash", "false-alarm"]);
  commitSkippingHooks();
  scan();

  run("git", ["switch", "--quiet", "-c", "taken-for-binary", "main"]);
  writeFileSync(at("apps/shop/config.txt"), `\0\n${secret}`);
  commitSkippingHooks();
  scan({ shouldFail: true });

  run("git", ["switch", "--quiet", "-c", "hidden-by-attributes", "main"]);
  writeFileSync(at(".gitattributes"), "*.txt -diff\n");
  writeFileSync(at("apps/shop/config.txt"), secret);
  commitSkippingHooks();
  scan({ shouldFail: true });

  run("git", ["switch", "--quiet", "-c", "inside-a-merge", "main"]);
  run("git", ["commit", "--quiet", "--no-verify", "--allow-empty", "-m", "Another commit"]);
  run("git", ["merge", "--quiet", "--no-ff", "--no-commit", "feat/cart"]);
  writeFileSync(at("apps/shop/config.txt"), secret);
  commitSkippingHooks();
  scan({ shouldFail: true });

  run("git", ["switch", "--quiet", "-c", "inside-a-merge-of-three", "main"]);
  run("git", ["branch", "side", "main"]);
  for (const branch of ["side", "inside-a-merge-of-three"]) {
    run("git", ["switch", "--quiet", branch]);
    run("git", ["commit", "--quiet", "--no-verify", "--allow-empty", "-m", `Commit on ${branch}`]);
  }
  run("git", ["merge", "--quiet", "--no-ff", "--no-commit", "feat/cart", "side"]);
  writeFileSync(at("apps/shop/config.txt"), secret);
  commitSkippingHooks();
  assert.equal(run("git", ["rev-list", "--count", "--min-parents=3", "HEAD"]).trim(), "1");
  scan({ shouldFail: true });

  // The branches above still hold their secrets.
  run("git", ["switch", "--quiet", "feat/cart"]);
  scan();

  const shallowClone = path.join(root, "shallow");
  run("git", ["clone", "--quiet", "--depth", "1", `file://${project}`, shallowClone]);
  assert.match(run(path.join(shallowClone, "scripts/scan-for-secrets.sh"), ["--history"], { shouldFail: true }), /doesn't have the whole history/);

  // Git can't read an old commit's file, and Gitleaks alone reports success.
  const damagedRepo = path.join(root, "damaged");
  cpSync(project, damagedRepo, { recursive: true, filter: (file) => path.basename(file) !== "node_modules" });
  const lostFile = run("git", ["rev-parse", "HEAD:apps/shop/cart.txt"]).trim();
  rmSync(path.join(damagedRepo, ".git/objects", lostFile.slice(0, 2), lostFile.slice(2)));
  assert.match(run(path.join(damagedRepo, "scripts/scan-for-secrets.sh"), ["--history"], { shouldFail: true }), /Git can't read the whole history/);
}

try {
  run("git", ["init", "--quiet", "-b", "main"]);
  run("node", [COPY_FILES, project]);
  fillGaps();
  run("node", [COPY_FILES, project, ...TYPESCRIPT_OPTIONS]);
  fillGaps(TYPESCRIPT_OPTIONS);
  writeFileSync(at(".nvmrc"), "26\n");
  writeFileSync(at(".gitignore"), "node_modules/\ndist/\n");
  writeFileSync(at("scripts/process-settings.json"), JSON.stringify({ bugTaskNumber: 0, parts: PARTS.map(({ name, folder }) => ({ name, folder })) }, null, 2));
  console.log(run("scripts/check-process.sh", []).trim());
  assert.match(run("node", ["scripts/decisions/decision-index.mjs", "--area", "process"]), /^13 decision records for process\n {2}0001 /);

  for (const options of [[], TYPESCRIPT_OPTIONS]) assert.doesNotMatch(run("node", [COPY_FILES, project, ...options]), /^(Copied|Replaced)/m);

  assert.match(run("apps/shop/check-fast.sh", [], { shouldFail: true }), /Run `npm ci`/);
  run("npm", ["install", "--no-audit", "--no-fund"]); // creates package-lock.json
  run("npm", ["ci", "--no-audit", "--no-fund"]);
  await checkParts();
  checkHooks();
  checkHistoryScan();
  run("node", ["--test", "scripts/**/*.test.mjs"]);

  const workflow = at(".github/workflows/pr-checks.yml");
  renameSync(workflow, at("moved.yml"));
  assert.match(run("scripts/check-process.sh", [], { shouldFail: true }), /pr-checks\.yml has problems:\s+the file doesn't exist/);
  renameSync(at("moved.yml"), workflow);

  appendFileSync(at("AGENTS.md"), "\nSee `guidelines/GONE.md`.\n");
  assert.match(run("scripts/check-process.sh", [], { shouldFail: true }), /guidelines\/GONE\.md/);

  const checkApprovedDesign = (decisionRecords) => {
    mkdirSync(at("documentation/techDesign/cart"), { recursive: true });
    writeFileSync(at("documentation/techDesign/cart/hld.md"), `# Cart\n\nTracked in: § 1\n\nStatus: approved\n\nDecision records: ${decisionRecords}\n`);
    return run("node", ["scripts/check-design-docs.mjs"], { shouldFail: true });
  };
  assert.match(checkApprovedDesign("open"), /line 7 isn't "Decision records/);
  const missingRecord = checkApprovedDesign("0001, 0099");
  assert.match(missingRecord, /0099, which doesn't exist/);
  assert.doesNotMatch(missingRecord, /0001/);
  console.log("The sample project passes its checks, and its checks and hooks stop each mistake.");
} finally {
  if (process.argv.includes("--keep")) console.log(`Kept in ${project}`);
  else rmSync(root, { recursive: true, force: true });
}
