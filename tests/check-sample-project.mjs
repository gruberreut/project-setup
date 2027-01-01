#!/usr/bin/env node
// Builds a small project from the files the skill copies, with a TypeScript part of
// each kind, and runs its checks and git hooks. Catches a file that works alone but not
// with the others. Needs Gitleaks, and the npm registry: like a real setup, it installs
// the newest versions that the preset allows.
//
// Usage: node tests/check-sample-project.mjs [--keep]
//   --keep  don't delete the project, and print where it is
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { LIBRARY_ADVICE } from "../skill/scripts/preset-mistakes.mjs";

const PARTS = [
  { name: "shop", folder: "apps/shop", kind: "react-vite" },
  { name: "orders", folder: "apps/orders", kind: "server" },
  { name: "prices", folder: "packages/prices", kind: "library" },
];
const CI_JOB = readFileSync(path.join(import.meta.dirname, "../skill/typescript/ci-job.yml"), "utf8").trimEnd();
const TRY_MISTAKES = path.join(import.meta.dirname, "../skill/scripts/try-mistakes.mjs");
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
  run("git", ["push", "--quiet", "--no-verify", "origin", "main"]);
  run("node", [".claude/skills/harness-review/is-review-due.mjs"]); // fails if it can't read the row or the history

  // Settings that hide the key from Gitleaks unless the hook turns them off.
  run("git", ["config", "color.ui", "always"]);
  assertCommitBlocked("apps/shop/config.txt", `token = "${fakeKey}"\n`, /found a secret/);
  run("git", ["config", "--unset", "color.ui"]);
  writeFileSync(at(".gitattributes"), "*.txt -diff\n");
  assertCommitBlocked("apps/shop/config.txt", `token = "${fakeKey}"\n`, /found a secret/);
  run("git", ["rm", "--quiet", "--force", ".gitattributes"]);
  // A NUL byte makes git take the file for binary.
  assertCommitBlocked("apps/shop/config.txt", `\0\ntoken = "${fakeKey}"\n`, /found a secret/);

  run("git", ["switch", "--quiet", "-c", "feat/cart"]);
  writeFileSync(at("apps/shop/cart.txt"), "The cart\n");
  run("git", ["add", "--all"]);
  run("git", ["commit", "--quiet", "-m", "Add the cart\n\nTasks: none — only a sample"]);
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

/** Adds code that has to pass, so that the mistakes are made next to it. */
function writeAllowedCode() {
  for (const { folder, kind } of PARTS) writeFiles(folder, { ...ALLOWED_CODE, ...(kind === "react-vite" && ALLOWED_REACT_CODE) });
  // A library's tests may use Node, and its code still may not.
  const library = PARTS.find(({ kind }) => kind === "library");
  writeFileSync(at(`${library.folder}/src/usesNode.test.ts`), `import { existsSync } from "node:fs";\nimport { expect, test } from "vitest";\n\ntest("runs in Node", () => expect(existsSync(process.cwd())).toBe(true));\n`);

  // The declaration that the library's configuration gives as an example has to pass its checks.
  const [, declaration] = readFileSync(at(`${library.folder}/tsconfig.src.json`), "utf8").match(/^ *\/\/ +(declare const .*)$/m);
  writeFileSync(at(`${library.folder}/src/sayHello.ts`), `${declaration}\n\nexport function sayHello() {\n  console.log("hello");\n}\n`);

  assert.doesNotMatch(run(`${library.folder}/check-all.sh`, []), LIBRARY_ADVICE);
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
  // Git packs its objects in the background, and checkHistoryScan removes one that isn't packed.
  run("git", ["config", "maintenance.auto", "false"]);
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
  writeAllowedCode();
  checkHooks();
  // Every mistake in the parts, the process checks and the hooks, as a real setup tries them.
  const result = run("node", [TRY_MISTAKES, project, ...TYPESCRIPT_OPTIONS]).trim();
  console.log(result);
  assert.match(result, /^Every mistake was caught\.$/m);
  assert.doesNotMatch(result, /^(?:Skipped|Not tried|What )/m);
  checkHistoryScan();
  run("node", ["--test", "scripts/**/*.test.mjs"]);

  const workflow = at(".github/workflows/pr-checks.yml");
  renameSync(workflow, at("moved.yml"));
  assert.match(run("scripts/check-process.sh", [], { shouldFail: true }), /pr-checks\.yml has problems:\s+the file doesn't exist/);
  renameSync(at("moved.yml"), workflow);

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
