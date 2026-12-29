import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { compareFiles, copyFiles, findGaps, findUncopied, parsePresetPart, parsePresetParts, planPresetCopies, projectPathOf } from "./copy-files.mjs";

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
  const git = (...args) =>
    execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", ...args], { cwd: project, stdio: "pipe" });
  git("init", "--quiet", "-b", "main");
  return {
    skill,
    project,
    git,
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

test("replaces a link itself, not the file it points to", (t) => {
  const { project, copy, read } = setUp(t, { "own.sh": "echo own\n" });
  mkdirSync(path.join(project, "scripts"));
  symlinkSync("../own.sh", path.join(project, "scripts/check.sh"));
  copy({ replace: ["scripts/check.sh"] });
  assert.equal(read("own.sh"), "echo own\n");
  assert.equal(read("scripts/check.sh"), "echo new\n");
  assert.equal(lstatSync(path.join(project, "scripts/check.sh")).isSymbolicLink(), false);
});

test("doesn't write through a link to a file that doesn't exist", (t) => {
  const { project, copy } = setUp(t);
  symlinkSync("gone.md", path.join(project, "AGENTS.md"));
  assert.deepEqual(copy().skipped, ["AGENTS.md"]);
  assert.equal(existsSync(path.join(project, "gone.md")), false);
});

test("changes nothing when a file to replace isn't the skill's, is a decision record, or isn't a script", (t) => {
  const { project, copy, read } = setUp(t, { "documentation/decisions/0004-use-prs.md": "# 0004. Use PRs\n", ".claude/skills/finish-pr/SKILL.md": "Mine\n" });
  assert.throws(() => copy({ replace: ["src/app.ts"] }), /no such file/);
  assert.throws(() => copy({ replace: ["documentation/decisions/0004-use-prs.md"] }), /isn't rewritten/);
  assert.throws(() => copy({ replace: ["scripts/check.sh", ".claude/skills/finish-pr/SKILL.md"] }), /only files in scripts\//);
  assert.equal(read(".claude/skills/finish-pr/SKILL.md"), "Mine\n");
  assert.equal(existsSync(path.join(project, "scripts/check.sh")), false);
  assert.equal(existsSync(path.join(project, "AGENTS.md")), false);
});

test("numbers the records after the project's own, in every decisions folder", (t) => {
  const { copy } = setUp(t, {
    "documentation/decisions/0003-own.md": "# 0003. Own\n",
    "apps/shop/decisions/0007-other.md": "# 0007. Other\n",
    ".gitignore": "/worktrees/\n",
    "worktrees/x/documentation/decisions/0900-use-prs.md": "# 0900. Use PRs\n",
  });
  assert.deepEqual(copy().copied.filter((file) => file.includes("decisions/")), ["documentation/decisions/0008-use-files.md", "documentation/decisions/0009-use-prs.md"]);
});

test("skips the numbers taken on a remote branch", (t) => {
  const { copy, git } = setUp(t, { "documentation/decisions/0006-open-pr.md": "# 0006. Open PR\n" });
  git("add", "-A");
  git("commit", "--quiet", "-m", "Add a record");
  git("update-ref", "refs/remotes/origin/feat/open-pr", "HEAD");
  git("rm", "--quiet", "documentation/decisions/0006-open-pr.md");
  assert.deepEqual(copy().copied.filter((file) => file.includes("decisions/")), ["documentation/decisions/0007-use-files.md", "documentation/decisions/0008-use-prs.md"]);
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

test("lists the files that weren't copied, except decision records", (t) => {
  const { skill, project, copy } = setUp(t);
  assert.deepEqual(findUncopied(skill, project), ["AGENTS.md", ".claude/skills/finish-pr/SKILL.md", "scripts/check.sh"]);
  copy();
  rmSync(path.join(project, "documentation"), { recursive: true });
  assert.deepEqual(findUncopied(skill, project), []);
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

test("reads a TypeScript part, and refuses an unknown kind or a folder the preset can't be used in", () => {
  assert.deepEqual(parsePresetPart("react-vite:apps/shop"), { kind: "react-vite", folder: "apps/shop", name: "shop" });
  assert.deepEqual(parsePresetPart("library:packages/unit-prices"), { kind: "library", folder: "packages/unit-prices", name: "unit-prices" });
  for (const text of ["react-vite", "web:apps/shop", "root:apps/shop", "react-vite:shop", "react-vite:../shop", "react-vite:apps/../shop", "react-vite:apps/shop/", "react-vite:apps/shop/admin", "react-vite:apps/Shop", "react-vite:apps/shop:x"]) {
    assert.throws(() => parsePresetPart(text), /expected root, or <kind>:<folder>/, text);
  }
});

test("refuses two TypeScript parts with one name, in the same folder or not", () => {
  assert.equal(parsePresetParts(["react-vite:apps/shop", "library:packages/prices"]).length, 2);
  assert.throws(() => parsePresetParts(["react-vite:apps/shop", "server:apps/shop"]), /two parts are named "shop"/);
  assert.throws(() => parsePresetParts(["react-vite:apps/shop", "library:packages/shop"]), /two parts are named "shop"/);
});

test("copies only the TypeScript preset's shared files for a part that has no preset", (t) => {
  const { project } = setUp(t);
  const targets = planPresetCopies(path.join(import.meta.dirname, "../typescript"), project, parsePresetParts(["root"])).map(({ target }) => target);
  assert.ok(targets.includes("tsconfig.base.json"));
  assert.deepEqual(targets.filter((file) => file.includes("/")), []);
});

test("copies the TypeScript preset's shared files once, and each part into its folder with its name", (t) => {
  const { project, read } = setUp(t, { "package.json": "{}\n" });
  const preset = path.join(project, "../preset");
  const presetFiles = { "root/package.json": "new\n", "root/dot-npmrc": "a=b\n", "react-vite/package.json": "@{{PACKAGE_NAME}}/{{PART_NAME}}\n", "react-vite/check-all.sh": "echo\n", "server/server.ts": "x\n" };
  for (const [file, text] of Object.entries(presetFiles)) {
    mkdirSync(path.dirname(path.join(preset, file)), { recursive: true });
    writeFileSync(path.join(preset, file), text);
  }
  chmodSync(path.join(preset, "react-vite/check-all.sh"), 0o755);
  const plan = () => planPresetCopies(preset, project, [parsePresetPart("react-vite:apps/shop"), parsePresetPart("react-vite:apps/admin")]);

  assert.deepEqual(findUncopied(preset, project, plan()), [".npmrc", "apps/shop/check-all.sh", "apps/shop/package.json", "apps/admin/check-all.sh", "apps/admin/package.json"]);
  const { copied, skipped } = copyFiles(preset, project, { copies: plan() });
  assert.deepEqual(copied, [".npmrc", "apps/shop/check-all.sh", "apps/shop/package.json", "apps/admin/check-all.sh", "apps/admin/package.json"]);
  assert.deepEqual(skipped, ["package.json"]);
  assert.equal(read("package.json"), "{}\n");
  assert.equal(read("apps/admin/package.json"), "@{{PACKAGE_NAME}}/admin\n");
  assert.ok(statSync(path.join(project, "apps/shop/check-all.sh")).mode & 0o100);

  assert.deepEqual(findUncopied(preset, project, plan()), []);
  assert.deepEqual(findGaps(preset, project, plan()).map(({ file, gap }) => `${file} ${gap}`), ["apps/shop/package.json {{PACKAGE_NAME}}", "apps/admin/package.json {{PACKAGE_NAME}}"]);
});
