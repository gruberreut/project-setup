import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("./next-number.sh", import.meta.url));

/** The script reads the settings of the repo it's in. */
const copyScriptsTo = (repo, bugTaskNumber) => {
  mkdirSync(path.join(repo, "scripts"));
  for (const file of ["next-number.sh", "process-settings.mjs", "require-node-version.mjs"]) {
    copyFileSync(path.join(import.meta.dirname, file), path.join(repo, "scripts", file));
  }
  writeFileSync(path.join(repo, "scripts/process-settings.json"), JSON.stringify({ bugTaskNumber, parts: [] }));
};

/** Runs the script in a new repo with these files uncommitted, and others only on another branch of its remote. */
const nextNumber = (kind, { workingTree = [], remoteBranch = [], bugTaskNumber = 1 }) => {
  const root = mkdtempSync(path.join(tmpdir(), "next-number-"));
  const remote = path.join(root, "remote");
  const clone = path.join(root, "clone");
  const git = (cwd, ...args) =>
    execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", ...args], { cwd, stdio: "pipe" });
  const addFiles = (repo, files) => {
    for (const file of files) {
      mkdirSync(path.join(repo, path.dirname(file)), { recursive: true });
      writeFileSync(path.join(repo, file), "");
    }
  };
  try {
    git(root, "init", "--quiet", "--initial-branch=main", remote);
    git(remote, "commit", "--quiet", "--allow-empty", "-m", "Start");
    git(root, "clone", "--quiet", remote, clone);
    // Pushed after the clone, so the script has to fetch it.
    git(remote, "checkout", "--quiet", "-b", "open-pr");
    addFiles(remote, remoteBranch);
    git(remote, "add", "--all");
    git(remote, "commit", "--quiet", "--allow-empty", "-m", "Add files");
    addFiles(clone, workingTree);
    copyScriptsTo(clone, bugTaskNumber);
    return execFileSync("bash", ["scripts/next-number.sh", kind], { cwd: clone, encoding: "utf8" }).trim();
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
};

const FILES = [
  "tasks/tech/p2-9-tech-a.md",
  "tasks/done/12-feature-archived.md",
  "tasks/bug/p1-1.9-bug-a.md",
  "tasks/done/1.10-bug-archived.md",
  "documentation/decisions/0008-a.md",
  "apps/shop/decisions/0009-b.md",
];

test("each kind has its own numbers and format, across all its folders", () => {
  assert.equal(nextNumber("section", { workingTree: FILES }), "13");
  assert.equal(nextNumber("bug", { workingTree: FILES }), "1.11");
  assert.equal(nextNumber("decision", { workingTree: FILES }), "0010");
});

test("counts a number taken only on another remote branch", () => {
  assert.equal(nextNumber("section", { workingTree: FILES, remoteBranch: ["tasks/tech/p1-20-tech-b.md"] }), "21");
  assert.equal(nextNumber("bug", { workingTree: FILES, remoteBranch: ["tasks/bug/p1-1.30-bug-b.md"] }), "1.31");
  assert.equal(nextNumber("decision", { workingTree: FILES, remoteBranch: ["apps/orders/decisions/0040-c.md"] }), "0041");
});

test("starts at the first free number when there are no files of that kind", () => {
  assert.equal(nextNumber("section", {}), "2");
  assert.equal(nextNumber("bug", {}), "1.1");
  assert.equal(nextNumber("decision", {}), "0001");
});

test("follows the bug number in the settings file, and never gives it to another task", () => {
  const workingTree = ["tasks/tech/p2-9-tech-a.md", "tasks/bug/p2-10.4-bug-b.md", "tasks/bug/p2-1.7-bug-c.md"];
  assert.equal(nextNumber("section", { workingTree, bugTaskNumber: 10 }), "11");
  assert.equal(nextNumber("bug", { workingTree, bugTaskNumber: 10 }), "10.5");
  assert.equal(nextNumber("section", { bugTaskNumber: 10 }), "1");
});

test("rejects a missing or unknown kind", () => {
  for (const args of [[], ["task"]]) {
    const { status, stderr } = spawnSync("bash", [SCRIPT, ...args], { encoding: "utf8" });
    assert.equal(status, 1);
    assert.match(stderr, /usage: .* section\|bug\|decision/);
  }
});

test("works without a remote, and says nothing about it", (t) => {
  const repo = mkdtempSync(path.join(tmpdir(), "next-number-no-remote-"));
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  execFileSync("git", ["init", "--quiet", repo]);
  copyScriptsTo(repo, 1);
  const { stdout, stderr } = spawnSync("bash", [path.join(repo, "scripts/next-number.sh"), "section"], { encoding: "utf8" });
  assert.deepEqual([stdout, stderr], ["2\n", ""]);
});
