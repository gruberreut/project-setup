// With a small part and a fake Gitleaks. tests/check-sample-project.mjs runs the script with
// the real one, on parts made from the TypeScript preset.
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";
import { copyFiles } from "./copy-files.mjs";
import { listPresetMistakes } from "./preset-mistakes.mjs";
import { parseOwnMistakes } from "./try-mistakes.mjs";

const PROJECT_FILES = path.join(import.meta.dirname, "../project-files");
const SCRIPT = path.join(import.meta.dirname, "try-mistakes.mjs");
const CI_JOB = "  shop:\n    runs-on: ubuntu-latest\n    steps:\n      - run: apps/shop/check-all.sh";
const PART_FILES = {
  "check-fast.sh": '#!/bin/sh\ncd "$(dirname "$0")"\nif grep -n debugger main.txt; then echo "linter: remove it"; exit 1; fi\n',
  "check-all.sh": '#!/bin/sh\ncd "$(dirname "$0")"\n./check-fast.sh || exit 1\ngrep -q "1 + 1 = 2" test.txt || { echo "1 test failed"; exit 1; }\n',
  "main.txt": "hello\n",
  "test.txt": "1 + 1 = 2\n",
};
const LINT_MISTAKE = { part: "shop", what: "the linter", file: "main.txt", text: "debugger\n", command: "check-fast.sh", caughtBy: "linter: remove it" };
const TEST_MISTAKE = { part: "shop", what: "a failing test", file: "test.txt", text: "1 + 1 = 3\n", command: "check-all.sh", caughtBy: "1 test failed" };

const root = mkdtempSync(path.join(tmpdir(), "try-mistakes-test-"));
after(() => rmSync(root, { recursive: true, force: true }));
const write = (folder, files) => {
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
    writeFileSync(path.join(folder, file), text, { mode: text.startsWith("#!") ? 0o755 : 0o644 });
  }
};
write(path.join(root, "bin"), {
  gitleaks: '#!/bin/sh\n[ "$2" = --help ] && exit 0\nif git diff --cached | grep -q ghp_; then echo "RuleID:      github-pat"; exit 1; fi\n',
});
const ENV = {
  ...process.env,
  PATH: `${path.join(root, "bin")}:${process.env.PATH}`,
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_SYSTEM: "/dev/null",
  ...{ GIT_AUTHOR_NAME: "Test", GIT_AUTHOR_EMAIL: "test@example.com", GIT_COMMITTER_NAME: "Test", GIT_COMMITTER_EMAIL: "test@example.com" },
};

const createdProject = path.join(root, "created");
mkdirSync(createdProject);
const gitIn = (folder, ...args) => execFileSync("git", args, { cwd: folder, env: ENV, encoding: "utf8" });
gitIn(createdProject, "init", "--quiet", "-b", "main");
for (const file of copyFiles(PROJECT_FILES, createdProject, { today: "2027-01-15" }).copied) {
  const text = readFileSync(path.join(createdProject, file), "utf8");
  const filled = text.replaceAll("{{PART_JOBS}}", CI_JOB).replaceAll("{{PART_JOB_NAMES}}", "shop").replace(/\{\{[A-Z_]+\}\}/g, "0");
  if (filled !== text) writeFileSync(path.join(createdProject, file), filled);
}
write(createdProject, { "scripts/process-settings.json": '{ "bugTaskNumber": 0, "parts": [{ "name": "shop", "folder": "apps/shop" }] }\n' });
write(path.join(createdProject, "apps/shop"), PART_FILES);

/** A project with the given files, committed, and a folder that only holds the script's temporary files. */
function createProject(t, files = {}) {
  const folder = mkdtempSync(path.join(root, "test-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const project = path.join(folder, "project");
  const temporary = path.join(folder, "temporary");
  mkdirSync(temporary);
  cpSync(createdProject, project, { recursive: true });
  for (const [file, text] of Object.entries(files)) {
    if (text === null) rmSync(path.join(project, file));
    else write(project, { [file]: text });
  }
  gitIn(project, "add", "--all");
  gitIn(project, "commit", "--quiet", "--no-verify", "-m", "Set up");
  return { project, temporary };
}

async function tryMistakes({ project, temporary }, own, args = []) {
  const ownFile = path.join(project, "own-mistakes.json");
  if (own) writeFileSync(ownFile, JSON.stringify(own));
  const options = own ? ["--own-mistakes", ownFile, ...args] : args;
  const child = spawn("node", [SCRIPT, project, ...options], { env: { ...ENV, TMPDIR: temporary }, stdio: ["ignore", "pipe", "pipe"] });
  let output = "";
  for (const stream of [child.stdout, child.stderr]) stream.setEncoding("utf8").on("data", (text) => (output += text));
  const [status] = await once(child, "close");
  rmSync(ownFile, { force: true });
  assert.deepEqual(readdirSync(temporary), [], "the copy is deleted");
  return { status, output };
}

const readState = (project) => [gitIn(project, "rev-parse", "HEAD"), gitIn(project, "status", "--short", "--ignored"), gitIn(project, "for-each-ref"), readFileSync(path.join(project, ".git/config"), "utf8")];

// Most of the time goes to waiting for git and the checks, so several run at once.
describe("try-mistakes.mjs", { concurrency: 4 }, () => {
  test("reports that every mistake was caught, and leaves the project as it was", async (t) => {
    const project = createProject(t);
    const before = readState(project.project);
    const { status, output } = await tryMistakes(project, { mistakes: [LINT_MISTAKE, TEST_MISTAKE] });
    assert.match(output, /^apps\/shop: 3 of 3 .*\nprocess checks: 5 of 5 .*\ncommit hook: 3 of 3 .*\npush hook: 4 of 4 .*\n\nWhat apps\/shop runs that this script has no mistakes for:\n {2}check-fast\.sh: cd [^]*\n {2}check-all\.sh: grep [^]*\nThe mistakes you gave for it: the linter \(check-fast\.sh\), a failing test \(check-all\.sh\)\n\nEvery mistake was caught\.\nCompare the two lists/);
    assert.equal(status, 0);
    assert.deepEqual(readState(project.project), before);
  });

  test("lists what broken hooks and a broken process check let through", async (t) => {
    const alwaysPasses = "#!/bin/sh\nexit 0\n";
    const project = createProject(t, {
      ".githooks/pre-commit": alwaysPasses,
      ".githooks/pre-push": alwaysPasses,
      "scripts/check-process.sh": readFileSync(path.join(PROJECT_FILES, "scripts/check-process.sh"), "utf8").replace(" check-ci-jobs", ""),
    });
    const { status, output } = await tryMistakes(project, { mistakes: [LINT_MISTAKE, TEST_MISTAKE] });
    assert.equal(status, 1);
    assert.match(output, /process checks: 4 of 5 [^]*commit hook: 0 of 3 [^]*push hook: 1 of 4 /);
    assert.match(output, /NOT CAUGHT:\n {2}process checks: a CI job that can't block a merge: shop: nothing stopped it\n {2}commit hook: a secret: nothing stopped it\n/);
    assert.doesNotMatch(output, /Every mistake was caught/);
  });

  test("doesn't count a failure for another reason", async (t) => {
    const { status, output } = await tryMistakes(createProject(t), { mistakes: [{ ...LINT_MISTAKE, caughtBy: "type checker" }, TEST_MISTAKE] });
    assert.equal(status, 1);
    assert.match(output, /apps\/shop: 1 of 3 [^]*the linter \(check-fast\.sh\): it failed, but without saying type checker\. Its output ends with:\n[^]*linter: remove it/);
  });

  test("says what's still to try, and what the project doesn't have", async (t) => {
    const project = createProject(t, {
      "scripts/check-design-docs.mjs": null,
      "scripts/check-design-docs.test.mjs": null,
      "documentation/decisions/0006-design-before-code.md": null, // names the script
      "scripts/check-process.sh": readFileSync(path.join(PROJECT_FILES, "scripts/check-process.sh"), "utf8").replace(" check-design-docs", ""),
    });
    const { status, output } = await tryMistakes(project);
    assert.equal(status, 1);
    assert.match(output, /Still to try:\n {2}apps\/shop: a mistake for each tool in check-fast\.sh, [^]*\n {2}apps\/shop: a mistake for each tool that only check-all\.sh runs/);
    assert.match(output, /Skipped:\n {2}process checks: an approved design without its fixed lines: the project has no scripts\/check-design-docs\.mjs/);
    assert.doesNotMatch(output, /Every mistake was caught/);
  });

  test("counts a mistake that only check-all.sh finds as still to try", async (t) => {
    const { status, output } = await tryMistakes(createProject(t), { mistakes: [LINT_MISTAKE] });
    assert.equal(status, 1);
    assert.match(output, /Still to try:\n {2}apps\/shop: a mistake for each tool that only check-all\.sh runs/);
    assert.doesNotMatch(output, /check-fast\.sh, with --own-mistakes|was caught/);
  });

  test("names the parts that --only leaves out, and doesn't say that everything was caught", async (t) => {
    const workflow = readFileSync(path.join(createdProject, ".github/workflows/pr-checks.yml"), "utf8");
    const project = createProject(t, {
      "scripts/process-settings.json": '{ "bugTaskNumber": 0, "parts": [{ "name": "shop", "folder": "apps/shop" }, { "name": "orders", "folder": "apps/orders" }] }\n',
      ".github/workflows/pr-checks.yml": workflow.replace(CI_JOB, `${CI_JOB}\n\n${CI_JOB.replaceAll("shop", "orders")}`).replace("needs: [shop,", "needs: [shop, orders,"),
      "apps/orders/check-all.sh": "#!/bin/sh\nexit 1\n", // would stop everything if it ran
      "apps/orders/check-fast.sh": "#!/bin/sh\nexit 1\n",
    });
    const { status, output } = await tryMistakes(project, { mistakes: [LINT_MISTAKE, TEST_MISTAKE] }, ["--only", "shop"]);
    assert.match(output, /Not tried, because --only leaves them out:\n {2}apps\/orders\n\nEvery mistake that was tried was caught, but not every part was tried\./);
    assert.doesNotMatch(output, /Every mistake was caught/);
    assert.equal(status, 0);
  });

  test("prints what was added to a preset's commands and linter settings, also when a mistake was given", async (t) => {
    // The commands aren't the preset's, so its own mistakes aren't caught here.
    const presetSettings = readFileSync(path.join(import.meta.dirname, "../typescript/server/eslint.config.js"), "utf8");
    const project = createProject(t, { "apps/shop/eslint.config.js": presetSettings.replace("packagesNotInLogic: []", 'packagesNotInLogic: ["pg"]') });
    const { output } = await tryMistakes(project, { mistakes: [LINT_MISTAKE] }, ["--typescript", "server:apps/shop"]);
    assert.match(output, /What apps\/shop runs that this script has no mistakes for:[^]*check-fast\.sh: if grep -n debugger [^]*\n {2}eslint\.config\.js: packagesNotInLogic: \["pg"\],\nThe mistakes you gave for it: the linter \(check-fast\.sh\)/);
  });

  test("works with an older design check, and uses only a record that the check reads", async (t) => {
    const designCheck = readFileSync(path.join(PROJECT_FILES, "scripts/check-design-docs.mjs"), "utf8");
    const project = createProject(t, {
      "scripts/check-design-docs.mjs": designCheck.replaceAll("Decision records", "Decisions"),
      "apps/shop/notes/decisions/0001-old.md": "# 0001. Old\n\nStatus: Accepted\n",
    });
    const { status, output } = await tryMistakes(project, { mistakes: [LINT_MISTAKE, TEST_MISTAKE] });
    assert.match(output, /process checks: 5 of 5 /);
    assert.match(output, /Skipped:\n {2}process checks: an approved design without its "Decision records" line: the project's scripts\/check-design-docs\.mjs doesn't check that line/);
    assert.equal(status, 0);
  });

  test("proves nothing when something already fails without a mistake", async (t) => {
    const failingPart = await tryMistakes(createProject(t, { "apps/shop/test.txt": "1 + 1 = 3\n" }), { mistakes: [LINT_MISTAKE] });
    assert.equal(failingPart.status, 1);
    assert.match(failingPart.output, /apps\/shop\/check-all\.sh fails without a mistake[^]*1 test failed/);

    const failingProcessCheck = await tryMistakes(createProject(t, { "guidelines/EXTRA.md": "See `guidelines/GONE.md`.\n" }), { mistakes: [LINT_MISTAKE] });
    assert.equal(failingProcessCheck.status, 1);
    assert.match(failingProcessCheck.output, /The process checks fail without a mistake/);

    const missingCommand = await tryMistakes(createProject(t, { "apps/shop/check-all.sh": null }), { mistakes: [LINT_MISTAKE] });
    assert.equal(missingCommand.status, 1);
    assert.match(missingCommand.output, /check-all\.sh couldn't run/);
  });

  test("refuses what it can't use", async (t) => {
    const project = createProject(t);
    const unclear = await tryMistakes(createProject(t, { "apps/shop/check-all.sh": "#!/bin/sh\necho linter: remove it if it complains\n" }), { mistakes: [LINT_MISTAKE] });
    assert.match(unclear.output, /prints "linter: remove it" without a mistake too/);
    const diverted = await tryMistakes(project, { install: ["git config remote.origin.pushurl https://example.com/shop.git"], mistakes: [LINT_MISTAKE] });
    assert.match(diverted.output, /would push to https:\/\/example\.com\/shop\.git/);
    const wrongFolder = await tryMistakes(project, undefined, ["--typescript", "server:apps/orders"]);
    assert.match(wrongFolder.output, /has no part in apps\/orders/);
    const unknownPart = await tryMistakes(project, undefined, ["--only", "orders"]);
    assert.match(unknownPart.output, /has no part "orders"/);
    write(project.project, { "notes.txt": "Not committed\n" });
    const uncommitted = await tryMistakes(project, { mistakes: [LINT_MISTAKE] });
    assert.match(uncommitted.output, /commit these first:\n\?\? notes\.txt/);
    const inGit = await tryMistakes(createProject(t, { "own-mistakes.json": "{}\n" }), { mistakes: [LINT_MISTAKE] });
    assert.match(inGit.output, /own-mistakes\.json is in git/);
    const shallowClone = { ...project, project: path.join(path.dirname(project.project), "shallow") };
    gitIn(project.project, "commit", "--quiet", "--no-verify", "--allow-empty", "-m", "Another commit");
    gitIn(project.project, "clone", "--quiet", "--depth", "1", `file://${project.project}`, shallowClone.project);
    const shallow = await tryMistakes(shallowClone);
    assert.match(shallow.output, /Run git fetch --unshallow first/);
    for (const { status, output } of [unclear, diverted, wrongFolder, unknownPart, uncommitted, inGit, shallow]) {
      assert.equal(status, 1);
      assert.doesNotMatch(output, /Every mistake was caught/);
    }
  });

  test("deletes the copy when it's stopped", async (t) => {
    const { project, temporary } = createProject(t);
    const ownFile = path.join(project, "own-mistakes.json");
    writeFileSync(ownFile, JSON.stringify({ install: ["touch ../../installing; sleep 60"], mistakes: [LINT_MISTAKE] }));
    const child = spawn("node", [SCRIPT, project, "--own-mistakes", ownFile], { env: { ...ENV, TMPDIR: temporary }, stdio: "ignore" });
    const ended = new Promise((resolve) => child.on("close", resolve));
    while (!existsSync(path.join(temporary, "installing")) && child.exitCode === null) await new Promise((resolve) => setTimeout(resolve, 50));
    child.kill("SIGTERM");
    assert.equal(await ended, 1);
    assert.deepEqual(readdirSync(temporary), ["installing"]);
  });

  test("reports each problem in the given mistakes", async () => {
    const parts = [{ name: "shop", folder: "apps/shop" }];
    const parse = (value) => () => parseOwnMistakes(JSON.stringify(value), parts);
    assert.deepEqual(parse({ install: ["uv sync"], mistakes: [LINT_MISTAKE] })(), { install: ["uv sync"], mistakes: [LINT_MISTAKE] });
    assert.throws(parse({ mistake: [] }), /unknown key "mistake"/);
    assert.throws(parse({ mistakes: [{ ...LINT_MISTAKE, part: "orders" }] }), /mistakes\[0\]: no part "orders" is tried; use shop/);
    assert.throws(parse({ mistakes: [{ ...LINT_MISTAKE, command: "npm test" }] }), /isn't check-fast\.sh or check-all\.sh/);
    assert.throws(parse({ mistakes: [{ ...LINT_MISTAKE, file: "../../../outside.txt" }] }), /isn't inside the part's folder/);
    assert.throws(parse({ mistakes: [{ ...LINT_MISTAKE, caughtBy: "" }] }), /needs "caughtBy"/);
  });

  test("knows which settings allow a library what would be a mistake in others", async () => {
    const settings = readFileSync(path.join(import.meta.dirname, "../typescript/library/tsconfig.src.json"), "utf8");
    const listAllowed = (text) =>
      listPresetMistakes("library")
        .oneAtATime.filter(({ unless = [] }) => unless.some(({ isIn }) => isIn(text)))
        .map(({ what }) => what);
    assert.deepEqual(listAllowed(settings), []);
    assert.deepEqual(listAllowed(settings.replace('"types": []', '"types": ["node"]')), ["a global that Node and browsers share", "a Node global", "a Node import", "a Node import without its prefix"]);
    assert.deepEqual(listAllowed(settings.replace('"lib": ["ES2024"]', '"lib": ["ES2024", "DOM", "DOM.Iterable"]')), ["a global that Node and browsers share", "a browser global"]);
    assert.deepEqual(listAllowed(settings.replace('"lib": ["ES2024"]', '"lib": ["es2024", "dom"]')), ["a global that Node and browsers share", "a browser global"]);
    for (const comment of ['// "types": ["node"],', '"target": "ES2024", // "types": ["node"]', '/* "types": ["node"], */']) {
      assert.deepEqual(listAllowed(settings.replace('"types": []', `${comment}\n    "types": []`)), [], comment);
    }
    const withGlobs = '{ "include": ["src/**/*"], "types": ["node"], "exclude": ["**/*.test.*"] }';
    assert.equal(listAllowed(withGlobs).length, 4);
  });

  test("reports a check-all.sh that doesn't run the fast checks", async (t) => {
    const project = createProject(t, { "apps/shop/check-all.sh": PART_FILES["check-all.sh"].replace("./check-fast.sh || exit 1\n", "") });
    const { status, output } = await tryMistakes(project, { mistakes: [LINT_MISTAKE, TEST_MISTAKE] });
    assert.equal(status, 1);
    assert.match(output, /apps\/shop: the linter \(check-all\.sh, which has to run check-fast\.sh\): nothing stopped it/);
  });

  test("doesn't count a mistake for check-all.sh that the fast checks already stop", async (t) => {
    const { status, output } = await tryMistakes(createProject(t), { mistakes: [LINT_MISTAKE, { ...LINT_MISTAKE, command: "check-all.sh" }] });
    assert.equal(status, 1);
    assert.match(output, /check-fast\.sh already stops this mistake/);
  });

  test("proves nothing when check-fast.sh fails on its own", async (t) => {
    const project = createProject(t, {
      "apps/shop/check-fast.sh": "#!/bin/sh\necho always; exit 1\n",
      "apps/shop/check-all.sh": "#!/bin/sh\nexit 0\n",
    });
    const { status, output } = await tryMistakes(project, { mistakes: [LINT_MISTAKE, TEST_MISTAKE] });
    assert.equal(status, 1);
    assert.match(output, /check-fast\.sh fails without a mistake/);
  });

  test("doesn't wait for a service that an install command starts, and stops it at the end", async (t) => {
    const project = createProject(t);
    const pidFile = path.join(project.project, "../service.pid");
    const { status } = await tryMistakes(project, { install: [`sleep 300 & echo $! > "${pidFile}"`], mistakes: [LINT_MISTAKE, TEST_MISTAKE] });
    assert.equal(status, 0);
    const pid = Number(readFileSync(pidFile, "utf8"));
    assert.ok(pid > 0);
    // It can be a moment before the system has removed it.
    const state = spawnSync("ps", ["-o", "stat=", "-p", String(pid)], { encoding: "utf8" }).stdout.trim();
    assert.match(state, /^(?:Z.*)?$/);
  });
});
