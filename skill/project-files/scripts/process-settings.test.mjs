import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { findSettingsProblems } from "./process-settings.mjs";

const REPO = {
  hasFolder: (folder) => ["apps/shop", "apps/orders"].includes(folder),
  hasFile: (file) => file === "documentation/ONBOARDING.md",
};
const SETTINGS = {
  bugTaskNumber: 0,
  parts: [{ name: "shop", folder: "apps/shop" }, { name: "orders", folder: "apps/orders" }],
  docPathCheck: {
    extraFiles: ["documentation/ONBOARDING.md"],
    allowedMissingPaths: [{ file: "documentation/ONBOARDING.md", paths: ["Example.ts"], reason: "An example" }],
  },
};

const problemsWith = (changes) => findSettingsProblems({ ...SETTINGS, ...changes }, REPO);
const assertOnlyProblem = (changes, expected) => {
  const problems = problemsWith(changes);
  assert.equal(problems.length, 1, problems.join("\n"));
  assert.match(problems[0], expected);
};

test("accepts full settings, and ones with no parts and no doc path exceptions", () => {
  assert.deepEqual(problemsWith({}), ["deliberate mistake"]);
  assert.deepEqual(findSettingsProblems({ bugTaskNumber: 10, parts: [] }, REPO), []);
});

test("reports an unknown key at every level", () => {
  assertOnlyProblem({ part: [] }, /unknown key "part"; use bugTaskNumber, parts, docPathCheck/);
  assertOnlyProblem({ parts: [{ name: "shop", folder: "apps/shop", path: "x" }] }, /parts\[0\]: unknown key "path"/);
  assertOnlyProblem({ docPathCheck: { extrafiles: [] } }, /docPathCheck: unknown key "extrafiles"/);
  assertOnlyProblem(
    { docPathCheck: { allowedMissingPaths: [{ file: "documentation/ONBOARDING.md", paths: ["a.ts"], reason: "x", why: "y" }] } },
    /allowedMissingPaths\[0\]: unknown key "why"/,
  );
});

test("reports a missing or invalid bug number", () => {
  for (const bugTaskNumber of [undefined, -1, 1.5, "1"]) assertOnlyProblem({ bugTaskNumber }, /bugTaskNumber isn't 0 or a higher whole number/);
});

test("reports a part's invalid, reserved or repeated name", () => {
  const named = (name) => ({ parts: [{ name, folder: "apps/shop" }] });
  for (const name of [undefined, "", "Shop", "my shop", "shop-"]) assertOnlyProblem(named(name), /lowercase words/);
  for (const name of ["process", "process-checks", "secret-scan", "all-checks-passed"]) assertOnlyProblem(named(name), /is reserved/);
  assertOnlyProblem({ parts: [{ name: "shop", folder: "apps/shop" }, { name: "shop", folder: "apps/orders" }] }, /"shop" is used twice/);
});

test("reports a part's invalid, missing or repeated folder", () => {
  const inFolder = (folder) => ({ parts: [{ name: "shop", folder }] });
  for (const folder of [undefined, "", "/apps/shop", "../shop", "apps/shop/", "./apps/shop", "."]) assertOnlyProblem(inFolder(folder), /isn't a path from the repo's root/);
  assertOnlyProblem(inFolder("apps/gone"), /apps\/gone doesn't exist/);
  assertOnlyProblem({ parts: [{ name: "shop", folder: "apps/shop" }, { name: "orders", folder: "apps/shop" }] }, /apps\/shop is used twice/);
});

test("reports a doc path exception that names a missing file, no paths or no reason", () => {
  const allowing = (entry) => ({ docPathCheck: { allowedMissingPaths: [{ file: "documentation/ONBOARDING.md", paths: ["a.ts"], reason: "x", ...entry }] } });
  assertOnlyProblem({ docPathCheck: { extraFiles: ["GONE.md"] } }, /GONE\.md doesn't exist/);
  assertOnlyProblem(allowing({ file: "GONE.md" }), /GONE\.md doesn't exist/);
  for (const paths of [undefined, [], "a.ts", [""]]) assertOnlyProblem(allowing({ paths }), /isn't a list of paths/);
  for (const reason of [undefined, " "]) assertOnlyProblem(allowing({ reason }), /needs a reason/);
});

test("reports values of the wrong type instead of crashing", () => {
  for (const settings of [null, [], "text"]) assert.deepEqual(findSettingsProblems(settings, REPO), ["isn't a JSON object"]);
  assertOnlyProblem({ parts: undefined }, /parts isn't a list/);
  assertOnlyProblem({ parts: ["shop"] }, /parts\[0\] isn't an object/);
  assertOnlyProblem({ docPathCheck: null }, /docPathCheck isn't an object/);
  assertOnlyProblem({ docPathCheck: { extraFiles: "a.md" } }, /extraFiles isn't a list/);
  assertOnlyProblem({ docPathCheck: { allowedMissingPaths: {} } }, /allowedMissingPaths isn't a list/);
});

test("a script stops with a clear message when the file is missing, isn't JSON or has problems", (t) => {
  const repoRoot = mkdtempSync(path.join(tmpdir(), "process-settings-"));
  t.after(() => rmSync(repoRoot, { recursive: true }));
  mkdirSync(path.join(repoRoot, "scripts"));
  for (const file of ["process-settings.mjs", "require-node-version.mjs"]) copyFileSync(path.join(import.meta.dirname, file), path.join(repoRoot, "scripts", file));
  const readBugTaskNumber = (content) => {
    if (content !== undefined) writeFileSync(path.join(repoRoot, "scripts/process-settings.json"), content);
    return spawnSync(process.execPath, [path.join(repoRoot, "scripts/process-settings.mjs"), "--bug-task-number"], { encoding: "utf8" });
  };
  for (const [content, expected] of [[undefined, /doesn't exist/], ["{", /can't be read as JSON/], ['{"bugTaskNumber":-1,"parts":[]}', /has problems:\n\n {2}bugTaskNumber/]]) {
    const { status, stderr } = readBugTaskNumber(content);
    assert.equal(status, 1);
    assert.match(stderr, expected);
  }
  assert.equal(readBugTaskNumber('{"bugTaskNumber":10,"parts":[]}').stdout, "10\n");
});
