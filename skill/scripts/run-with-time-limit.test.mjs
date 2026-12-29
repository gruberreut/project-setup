import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";

const run = (seconds, shellCode, ...args) =>
  spawnSync("bash", [path.join(import.meta.dirname, "run-with-time-limit.sh"), String(seconds), "sh", "-c", shellCode, "sh", ...args], { encoding: "utf8", timeout: 20_000 });

test("passes on the command's output and status", () => {
  const { status, stdout, stderr } = run(10, "echo out; echo err >&2; exit 7");
  assert.deepEqual([status, stdout, stderr], [7, "out\n", "err\n"]);
});

// Both have a second to set their trap.
test("lets the command clean up before it's stopped", () => {
  const { status, stdout } = run(1, `trap 'echo cleaned up; exit 1' TERM; while :; do sleep 0.1; done`);
  assert.deepEqual([status, stdout], [124, "cleaned up\n"]);
});

test("stops a command that refuses to", () => {
  assert.equal(run(1, `trap '' TERM; while :; do sleep 0.1; done`).status, 124);
});

test("stops a slow command and what it started, without a message of its own", async (t) => {
  const folder = mkdtempSync(path.join(tmpdir(), "time-limit-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const marker = path.join(folder, "still-running");
  const { status, stdout, stderr } = run(0, `(sleep 3; touch "$1") & echo started; wait`, marker);
  assert.deepEqual([status, stdout, stderr], [124, "started\n", ""]);
  await wait(3500);
  assert.equal(existsSync(marker), false);
});
