#!/usr/bin/env node
// Prints the folder of each part that has staged changes, one per line, so the
// commit hook runs only those parts' checks.
//
// Usage: node scripts/list-changed-parts.mjs
import "./require-node-version.mjs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { readProcessSettingsOrExit } from "./process-settings.mjs";

/** @param files paths from the repo's root */
export const findChangedParts = (files, parts) => parts.filter(({ folder }) => files.some((file) => file.startsWith(`${folder}/`)));

function main() {
  const repoRoot = path.join(import.meta.dirname, "..");
  const { parts } = readProcessSettingsOrExit(repoRoot);
  // Without --no-renames, a file moved to another part would count only for its new one.
  const stagedFiles = execFileSync("git", ["diff", "--cached", "--name-only", "--no-renames", "-z"], { cwd: repoRoot, encoding: "utf8", maxBuffer: Infinity })
    .split("\0")
    .filter(Boolean);
  for (const { folder } of findChangedParts(stagedFiles, parts)) console.log(folder);
}

if (import.meta.main) main();
