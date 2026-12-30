import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

const CURRENT_FILES = {
  "tasks/README.md": "# Tasks\n",
  "tasks/bug/p2-10.1-bug-total.md": "### 10.1 Wrong total\n\n- [ ] Fix\n",
  "tasks/feature/p1-2-feature-cart.md": "## 2. Cart (`cart`)\n\n- [x] Design\n- [ ] Build\n",
  "tasks/done/p1-1-tech-setup.md": "## 1. Setup\n\n- [x] One\n",
};

function check(t, files, args = ["10"]) {
  const project = mkdtempSync(path.join(tmpdir(), "check-task-files-"));
  t.after(() => rmSync(project, { recursive: true }));
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(path.join(project, path.dirname(file)), { recursive: true });
    writeFileSync(path.join(project, file), text);
  }
  const { status, stdout, stderr } = spawnSync(process.execPath, [path.join(import.meta.dirname, "check-task-files.mjs"), project, ...args], { encoding: "utf8" });
  return { status, stdout, stderr };
}

function assertRefused(result, message) {
  assert.equal(result.status, 1, result.stdout);
  assert.match(result.stderr, message);
}

test("accepts task files in the current format, with the project's own bug number", (t) => {
  assert.deepEqual(check(t, CURRENT_FILES), { status: 0, stdout: "3 task files follow the current format.\n", stderr: "" });
  assertRefused(check(t, CURRENT_FILES, ["0"]), /bugs, and only bugs, are numbered 0\.N/);
});

test("names an archive file that holds many finished tasks", (t) => {
  const archive = "# Done\n\n## 3. Login\n\n- [x] One\n\n## 4. Search\n\n- [x] One\n";
  assertRefused(check(t, { ...CURRENT_FILES, "tasks/TASKS-DONE.md": archive }), /TASKS-DONE\.md: isn't in one of the task directories/);
  assertRefused(check(t, { ...CURRENT_FILES, "tasks/done/TASKS-DONE.md": archive }), /done\/TASKS-DONE\.md: the file name isn't/);
  const namedLikeATask = archive.replace("# Done\n\n", "");
  assertRefused(check(t, { ...CURRENT_FILES, "tasks/done/3-tech-finished.md": namedLikeATask }), /3-tech-finished\.md: also holds § 4/);
});

test("doesn't accept a project without task files", (t) => {
  assertRefused(check(t, {}), /^check-task-files: there's no folder .*tasks\n$/);
  assertRefused(check(t, { tasks: "One file\n" }), /there's no folder/);
  assertRefused(check(t, { "tasks/README.md": "# Tasks\n" }), /has no task files/);
});

test("needs a folder and a whole number", (t) => {
  for (const args of [[], ["ten"], ["-1"], [""], ["10", "extra"]]) assertRefused(check(t, CURRENT_FILES, args), /name the project's folder, then the number/);
});
