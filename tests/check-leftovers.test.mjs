import assert from "node:assert/strict";
import { test } from "node:test";
import { findLeftovers } from "./check-leftovers.mjs";

const leftoversIn = (text, file = "skill/project-files/AGENTS.template.md") => findLeftovers([{ file, text }]);

test("accepts text that makes sense in any project", () => {
  assert.deepEqual(leftoversIn("The priority of § <N> and `apps/shop`.\nSee `AGENTS.md` § Rules, and the search engine."), []);
  assert.deepEqual(leftoversIn("See `SKILL.md` § 2."), []);
});

test("reports a name, a folder and a task number, with the line", () => {
  assert.deepEqual(leftoversIn("fine\nsee § 71"), ["skill/project-files/AGENTS.template.md:2  a task number: see § 71"]);
  for (const text of ["Priori", "PrioriEngine", "@priori/web", "createdb priori_dev", "TempAppName", "--tendril-blue", "packages/engine/x.ts", "`apps/api/`", "apps/web"]) {
    assert.equal(leftoversIn(text).length, 1, text);
  }
});

test("reports a leftover in a file's path", () => {
  assert.match(leftoversIn("", "skill/typescript/apps/web/x.ts")[0], /in the file's path/);
});

test("allows task numbers, but not names, in tests", () => {
  const testFile = "skill/project-files/scripts/x.test.mjs";
  assert.deepEqual(leftoversIn("§ 71", testFile), []);
  assert.equal(leftoversIn("priori", testFile).length, 1);
});
