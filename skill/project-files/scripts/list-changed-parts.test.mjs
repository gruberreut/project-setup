import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { findChangedParts } from "./list-changed-parts.mjs";

const PARTS = [{ name: "shop", folder: "apps/shop" }, { name: "orders", folder: "apps/orders" }];

test("a part changed when one of its files did, not when a folder's name only starts the same", () => {
  assert.deepEqual(findChangedParts(["apps/orders/src/a.ts", "README.md"], PARTS), [PARTS[1]]);
  assert.deepEqual(findChangedParts(["apps/shop-admin/a.ts", "apps/shop"], PARTS), []);
});

/** Runs the script in a new repo where each part has one committed file, after a change to the working folder. */
function listAfter(t, change) {
  const repo = mkdtempSync(path.join(tmpdir(), "list-changed-parts-"));
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  const git = (...args) =>
    execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", ...args], { cwd: repo, stdio: "pipe" });
  mkdirSync(path.join(repo, "scripts"));
  for (const file of ["list-changed-parts.mjs", "process-settings.mjs", "require-node-version.mjs"]) {
    copyFileSync(path.join(import.meta.dirname, file), path.join(repo, "scripts", file));
  }
  writeFileSync(path.join(repo, "scripts/process-settings.json"), JSON.stringify({ bugTaskNumber: 0, parts: PARTS }));
  for (const { folder } of PARTS) {
    mkdirSync(path.join(repo, folder), { recursive: true });
    writeFileSync(path.join(repo, folder, "kept.txt"), "");
    writeFileSync(path.join(repo, folder, `${path.basename(folder)}.txt`), `the text of ${folder}\n`);
  }
  git("init", "--quiet");
  git("add", "--all");
  git("commit", "--quiet", "-m", "Start");
  change(repo, git);
  return execFileSync("node", ["scripts/list-changed-parts.mjs"], { cwd: repo, encoding: "utf8" });
}

test("prints only the parts with staged changes", (t) => {
  const printed = listAfter(t, (repo, git) => {
    writeFileSync(path.join(repo, "apps/shop/new file.txt"), "");
    git("add", "--all");
    writeFileSync(path.join(repo, "apps/orders/not-staged.txt"), "");
  });
  assert.equal(printed, "apps/shop\n");
});

test("prints a part that only lost a file", (t) => {
  assert.equal(listAfter(t, (repo, git) => git("rm", "--quiet", "apps/shop/shop.txt")), "apps/shop\n");
});

test("prints both parts when a file moved between them", (t) => {
  const printed = listAfter(t, (repo, git) => {
    renameSync(path.join(repo, "apps/shop/shop.txt"), path.join(repo, "apps/orders/moved.txt"));
    git("add", "--all");
  });
  assert.equal(printed, "apps/shop\napps/orders\n");
});

test("prints nothing when nothing is staged", (t) => {
  assert.equal(listAfter(t, () => {}), "");
});
