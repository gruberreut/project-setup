import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { findDesignDocProblems, readDesignDocs } from "./check-design-docs.mjs";
import { parseDecisions } from "./decisions/decision-records.mjs";

const SECTION_NUMBERS = new Set(["30", "56", "0.11"]);
const RECORD_NUMBERS = new Set(["0016", "0017"]);

const problemsIn = (openingLines, file = "topic/hld.md") =>
  findDesignDocProblems([{ file, text: `# Title\n\n${openingLines}\n\n## Context\n` }], SECTION_NUMBERS, RECORD_NUMBERS);

const problemsInApproved = (decisionRecordsLine) => problemsIn(`Tracked in: § 56\n\nStatus: approved\n\n${decisionRecordsLine}`);

test("accepts one or several sections, bugs included, and both statuses", () => {
  assert.deepEqual(problemsIn("Tracked in: § 56\n\nStatus: draft"), []);
  assert.deepEqual(problemsIn("Tracked in: § 56, § 30\n\nStatus: approved\n\nDecision records: 0016", "topic/lld.md"), []);
  assert.deepEqual(problemsIn("Tracked in: § 56, § 0.11\n\nStatus: draft"), []);
});

test("reports a section that doesn't exist", () => {
  assert.deepEqual(problemsIn("Tracked in: § 0.99\n\nStatus: draft"), ["topic/hld.md: tracked in § 0.99, which doesn't exist"]);
  assert.deepEqual(problemsIn("Tracked in: § 56, § 99\n\nStatus: draft"), ["topic/hld.md: tracked in § 99, which doesn't exist"]);
});

test("reports a missing or differently written line", () => {
  for (const trackedIn of ["Tracked in task § 56.", "Tracked in: § <N>", "Tracked in: § 56 and § 30"]) {
    assert.match(problemsIn(`${trackedIn}\n\nStatus: draft`).join("\n"), /^topic\/hld\.md: line 3 isn't [^\n]*$/);
  }
  for (const status of ["Status: done", "Status: approved (user)", ""]) {
    assert.match(problemsIn(`Tracked in: § 56\n\n${status}`).join("\n"), /^topic\/hld\.md: line 5 isn't [^\n]*$/);
  }
  assert.equal(findDesignDocProblems([{ file: "topic/hld.md", text: "" }], SECTION_NUMBERS, RECORD_NUMBERS).length, 2);
});

test("accepts an approved design that names its decision records, or says why there are none", () => {
  for (const line of ["0016", "0016, 0017", "none — it only affects this form", "none - it only affects this form"]) {
    assert.deepEqual(problemsInApproved(`Decision records: ${line}`), [], line);
  }
});

test("reports an approved design whose decision records line is missing, open or differently written", () => {
  for (const line of [
    "",
    "Decision records: open",
    "Decision records:",
    "Decision records: none",
    "Decision records: none —",
    "Decision records: none — <reason>",
    "Decision records: 16",
    "Decision records: 0016 and 0017",
    "Decision records: 0016, none — the rest is small",
    "Decisions: 0016",
  ]) {
    assert.match(problemsInApproved(line).join("\n"), /^topic\/hld\.md: is approved, but line 7 isn't [^\n]*$/, line);
  }
  assert.equal(findDesignDocProblems([{ file: "topic/hld.md", text: "# Title\n\nTracked in: § 56\n\nStatus: approved" }], SECTION_NUMBERS, RECORD_NUMBERS).length, 1);
});

test("reports a decision record that doesn't exist", () => {
  assert.deepEqual(problemsInApproved("Decision records: 0016, 0099"), ["topic/hld.md: names decision record 0099, which doesn't exist"]);
});

test("ignores the decision records line of a draft", () => {
  for (const line of ["", "Decision records: open", "Decision records: 0099", "Decision records: to discuss"]) {
    assert.deepEqual(problemsIn(`Tracked in: § 56\n\nStatus: draft\n\n${line}`), [], line);
  }
});

test("reads a design doc with Windows line endings", () => {
  const readWithWindowsLineEndings = (line) =>
    findDesignDocProblems(
      [{ file: "topic/hld.md", text: `# Title\r\n\r\nTracked in: § 56\r\n\r\nStatus: approved\r\n\r\n${line}\r\n` }],
      SECTION_NUMBERS,
      RECORD_NUMBERS,
    );
  assert.deepEqual(readWithWindowsLineEndings("Decision records: 0016"), []);
  assert.equal(readWithWindowsLineEndings("Decision records: open").length, 1);
});

test("finds a record in a part's folder, and one that was superseded", () => {
  const parts = [{ name: "shop", folder: "apps/shop" }];
  const { decisions } = parseDecisions(
    [
      { file: "apps/shop/decisions/0020-desktop-first.md", text: "# 0020. Desktop first\n\nStatus: Superseded by 0021\n" },
      { file: "documentation/decisions/0021-phone-first.md", text: "# 0021. Phone first\n\nStatus: Accepted\n" },
    ],
    parts,
  );
  const text = "# Title\n\nTracked in: § 56\n\nStatus: approved\n\nDecision records: 0020, 0021\n";
  assert.deepEqual(findDesignDocProblems([{ file: "topic/hld.md", text }], SECTION_NUMBERS, new Set(decisions.map(({ number }) => number))), []);
});

test("reports a design doc with another name", () => {
  assert.match(problemsIn("Tracked in: § 56\n\nStatus: draft", "topic/design.md").join("\n"), /<topic>\/hld\.md/);
});

test("reads the design docs, and accepts a project that has none yet", (t) => {
  const repoRoot = mkdtempSync(path.join(tmpdir(), "design-docs-"));
  t.after(() => rmSync(repoRoot, { recursive: true }));
  assert.deepEqual(readDesignDocs(repoRoot), []);
  mkdirSync(path.join(repoRoot, "documentation/techDesign/topic"), { recursive: true });
  writeFileSync(path.join(repoRoot, "documentation/techDesign/topic/hld.md"), "# Title\n");
  assert.deepEqual(readDesignDocs(repoRoot), [{ file: "topic/hld.md", text: "# Title\n" }]);
});
