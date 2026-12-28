import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { compareFiles, copyFiles, findGaps, projectPathOf } from "./copy-files.mjs";

const recordText = (title) => `# {{RECORD_NUMBER}}. ${title}\n\nDate: {{SETUP_DATE}}\n`;
const SKILL_FILES = {
  "AGENTS.template.md": "# {{PROJECT_NAME}}\n",
  "dot-claude/skills/finish-pr/SKILL.template.md": "Finish\n",
  "documentation/decisions/01-use-files.md": recordText("Use files"),
  "documentation/decisions/02-use-prs.md": recordText("Use PRs"),
  "scripts/check.sh": "echo new\n",
};

function setUp(t, projectFiles = {}) {
  const root = mkdtempSync(path.join(tmpdir(), "copy-files-"));
  t.after(() => rmSync(root, { recursive: true }));
  const write = (folder, files) => {
    mkdirSync(path.join(root, folder));
    for (const [file, text] of Object.entries(files)) {
      mkdirSync(path.join(root, folder, path.dirname(file)), { recursive: true });
      writeFileSync(path.join(root, folder, file), text);
    }
    return path.join(root, folder);
  };
  const skill = write("skill", SKILL_FILES);
  chmodSync(path.join(skill, "scripts/check.sh"), 0o755);
  const project = write("project", projectFiles);
  return {
    skill,
    project,
    copy: (options) => copyFiles(skill, project, { today: "2027-01-15", ...options }),
    read: (file) => readFileSync(path.join(project, file), "utf8"),
  };
}

test("restores the real names of guides, skills and hidden folders", () => {
  assert.equal(projectPathOf("dot-claude/skills/finish-pr/SKILL.template.md"), ".claude/skills/finish-pr/SKILL.md");
  assert.equal(projectPathOf("documentation/templates/hld.md"), "documentation/templates/hld.md");
});

test("copies every file into an empty project, numbers and dates the records, and keeps scripts executable", (t) => {
  const { project, copy, read } = setUp(t);
  assert.deepEqual(copy(), {
    copied: ["AGENTS.md", "documentation/decisions/0001-use-files.md", "documentation/decisions/0002-use-prs.md", ".claude/skills/finish-pr/SKILL.md", "scripts/check.sh"],
    replaced: [],
    skipped: [],
  });
  assert.equal(read("documentation/decisions/0002-use-prs.md"), "# 0002. Use PRs\n\nDate: 2027-01-15\n");
  assert.ok(statSync(path.join(project, "scripts/check.sh")).mode & 0o100);
});

test("never overwrites a file, unless it's named to be replaced", (t) => {
  const { copy, read } = setUp(t, { "scripts/check.sh": "echo old\n", "AGENTS.md": "# Mine\n" });
  assert.deepEqual(copy().skipped, ["AGENTS.md", "scripts/check.sh"]);
  assert.equal(read("scripts/check.sh"), "echo old\n");

  const { replaced } = copy({ replace: ["scripts/check.sh"] });
  assert.deepEqual(replaced, ["scripts/check.sh"]);
  assert.equal(read("scripts/check.sh"), "echo new\n");
  assert.equal(read("AGENTS.md"), "# Mine\n");
});

test("changes nothing when a file to replace isn't the skill's, or is a decision record", (t) => {
  const { project, copy } = setUp(t, { "documentation/decisions/0004-use-prs.md": "# 0004. Use PRs\n" });
  assert.throws(() => copy({ replace: ["src/app.ts"] }), /no such file/);
  assert.throws(() => copy({ replace: ["documentation/decisions/0004-use-prs.md"] }), /isn't rewritten/);
  assert.equal(existsSync(path.join(project, "AGENTS.md")), false);
});

test("numbers the records after the project's own, in every decisions folder", (t) => {
  const { copy } = setUp(t, {
    "documentation/decisions/0003-own.md": "# 0003. Own\n",
    "apps/shop/decisions/0007-other.md": "# 0007. Other\n",
    "node_modules/x/decisions/0900-not-ours.md": "# 0900. Not ours\n",
  });
  assert.deepEqual(copy().copied.filter((file) => file.includes("decisions/")), ["documentation/decisions/0008-use-files.md", "documentation/decisions/0009-use-prs.md"]);
});

test("copying again adds nothing, and finishes a copy that stopped halfway", (t) => {
  const { project, copy } = setUp(t);
  copy();
  assert.deepEqual(copy().copied, []);
  rmSync(path.join(project, "documentation/decisions/0002-use-prs.md"));
  assert.deepEqual(copy().copied, ["documentation/decisions/0002-use-prs.md"]);
});

test("finds unfilled gaps with their line, only in the copied files", (t) => {
  const { skill, project, copy } = setUp(t, { "src/view.html": "{{NOT_OURS}}\n" });
  copy();
  assert.deepEqual(findGaps(skill, project), [{ file: "AGENTS.md", line: 1, gap: "{{PROJECT_NAME}}" }]);
  writeFileSync(path.join(project, "AGENTS.md"), "# Shop\nIn CI, `${{ github.sha }}` isn't a gap.\n");
  assert.deepEqual(findGaps(skill, project), []);
});

test("compares the project's files with the skill's", (t) => {
  const { skill, project, copy } = setUp(t);
  copy();
  rmSync(path.join(project, ".claude"), { recursive: true });
  writeFileSync(path.join(project, "scripts/check.sh"), "echo changed\n");
  const { missing, different } = compareFiles(skill, project);
  assert.deepEqual(missing.map(({ target }) => target), [".claude/skills/finish-pr/SKILL.md"]);
  assert.deepEqual(different.map(({ target }) => target), ["scripts/check.sh"]);
});
