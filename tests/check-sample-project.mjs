#!/usr/bin/env node
// Builds a small project from the files the skill copies, and runs the process
// checks and git hooks in it. Catches a file that works alone but not with the
// others. Needs Gitleaks.
//
// Usage: node tests/check-sample-project.mjs [--keep]
//   --keep  don't delete the project, and print where it is
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { appendFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const COPY_FILES = path.join(import.meta.dirname, "../skill/scripts/copy-files.mjs");
/** What the agent would write into the gaps. */
const GAP_VALUES = {
  PROJECT_NAME: "Corner Shop",
  PROJECT_DESCRIPTION: "an app that takes orders for a small shop.",
  PART_ROWS: "| (none yet) | The application's parts | – |",
  COMMANDS: "scripts/next-number.sh section   # the next free task number",
  HOW_TO_TRY_THE_APP: "There's nothing to run yet.",
  BUG_TASK_NUMBER: "0",
  PART_JOBS: "  shop:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v7\n      - run: apps/shop/check-all.sh",
  PART_JOB_NAMES: "shop",
  BASELINE_ROW: "| 2027-01-15 | baseline | 50 | 900 | 0 | 950 | 150 |",
};

const GIT_ENV = {
  ...process.env,
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_SYSTEM: "/dev/null",
  ...{ GIT_AUTHOR_NAME: "Test", GIT_AUTHOR_EMAIL: "test@example.com", GIT_COMMITTER_NAME: "Test", GIT_COMMITTER_EMAIL: "test@example.com" },
};
/** Stands in for a real part: its check fails on a file that holds "MISTAKE". */
const PART = { name: "shop", folder: "apps/shop" };
const PART_CHECK = '#!/usr/bin/env bash\ncd "$(dirname "$0")" && ! grep -rn --exclude=check-fast.sh MISTAKE .\n';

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

function fillGaps() {
  const gapLines = run("node", [COPY_FILES, project, "--check-gaps"], { shouldFail: true });
  const files = new Set([...gapLines.matchAll(/^ {2}(.+):\d+ {2}\{\{/gm)].map(([, file]) => file));
  for (const file of files) {
    const text = readFileSync(at(file), "utf8").replace(/\{\{([A-Z_]+)\}\}/g, (gap, name) => GAP_VALUES[name] ?? gap);
    writeFileSync(at(file), text);
  }
  run("node", [COPY_FILES, project, "--check-gaps"]);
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

  assertCommitBlocked("apps/shop/a.txt", "MISTAKE\n", /a\.txt:1:MISTAKE[^]*Commit blocked[^]*apps\/shop\/check-fast\.sh/);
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
  cpSync(project, damagedRepo, { recursive: true });
  const lostFile = run("git", ["rev-parse", "HEAD:apps/shop/cart.txt"]).trim();
  rmSync(path.join(damagedRepo, ".git/objects", lostFile.slice(0, 2), lostFile.slice(2)));
  assert.match(run(path.join(damagedRepo, "scripts/scan-for-secrets.sh"), ["--history"], { shouldFail: true }), /Git can't read the whole history/);
}

try {
  run("git", ["init", "--quiet", "-b", "main"]);
  run("node", [COPY_FILES, project]);
  fillGaps();
  mkdirSync(at(PART.folder), { recursive: true });
  writeFileSync(at(`${PART.folder}/check-fast.sh`), PART_CHECK, { mode: 0o755 });
  writeFileSync(at(`${PART.folder}/check-all.sh`), '#!/usr/bin/env bash\n"$(dirname "$0")/check-fast.sh"\n', { mode: 0o755 });
  writeFileSync(at(".nvmrc"), "26\n");
  writeFileSync(at("scripts/process-settings.json"), JSON.stringify({ bugTaskNumber: 0, parts: [PART] }, null, 2));
  console.log(run("scripts/check-process.sh", []).trim());
  assert.match(run("node", ["scripts/decisions/decision-index.mjs", "--area", "process"]), /^13 decision records for process\n {2}0001 /);

  assert.doesNotMatch(run("node", [COPY_FILES, project]), /^(Copied|Replaced)/m);
  checkHooks();
  checkHistoryScan();
  run("node", ["--test", "scripts/**/*.test.mjs"]);

  const workflow = at(".github/workflows/pr-checks.yml");
  renameSync(workflow, at("moved.yml"));
  assert.match(run("scripts/check-process.sh", [], { shouldFail: true }), /pr-checks\.yml has problems:\s+the file doesn't exist/);
  renameSync(at("moved.yml"), workflow);

  appendFileSync(at("AGENTS.md"), "\nSee `guidelines/GONE.md`.\n");
  assert.match(run("scripts/check-process.sh", [], { shouldFail: true }), /guidelines\/GONE\.md/);
  console.log("The sample project passes its checks, and its checks and hooks stop each mistake.");
} finally {
  if (process.argv.includes("--keep")) console.log(`Kept in ${project}`);
  else rmSync(root, { recursive: true, force: true });
}
