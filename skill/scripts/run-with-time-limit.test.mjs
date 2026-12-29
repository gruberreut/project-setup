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

test("stops a slow command and what it started, without a message of its own", async (t) => {
  const folder = mkdtempSync(path.join(tmpdir(), "time-limit-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const marker = path.join(folder, "still-running");
  const { status, stdout, stderr } = run(0, `(sleep 3; touch "$1") & echo started; wait`, marker);
  assert.deepEqual([status, stdout, stderr], [124, "started\n", ""]);
  await wait(3500);
  assert.equal(existsSync(marker), false);
});
