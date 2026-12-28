#!/usr/bin/env node
// Prints the decision records: number, title, status, file and summary. Run it
// before changing a design or a process rule (AGENTS.md § Decision Records).
//
// Usage: node scripts/decisions/decision-index.mjs [--area <area>]
//   --area  only the decisions that affect this area, the shared ones included:
//           a part's name from scripts/process-settings.json, or "process"
import "../require-node-version.mjs";
import path from "node:path";
import { parseArgs } from "node:util";
import { readProcessSettingsOrExit } from "../process-settings.mjs";
import { listAreas, parseDecisions, readDecisionFiles } from "./decision-records.mjs";

/** @param decisions as returned by parseDecisions, with no problems reported */
export function formatDecisionIndex(decisions, { area } = {}) {
  const shownDecisions = decisions.filter((decision) => !area || decision.affectedAreas.includes(area));
  return [
    `${shownDecisions.length} decision records${area ? ` for ${area}` : ""}`,
    ...shownDecisions.map(({ number, title, status, file, summary }) => `  ${number} ${title} (${status})\n     ${file}\n     ${summary}`),
  ].join("\n");
}

function main() {
  const { area } = parseArgs({ options: { area: { type: "string" } } }).values;
  const repoRoot = path.join(import.meta.dirname, "../..");
  const { parts } = readProcessSettingsOrExit(repoRoot);
  const areas = listAreas(parts);
  if (area !== undefined && !areas.includes(area)) {
    console.error(`--area must be one of: ${areas.join(", ")}`);
    process.exitCode = 1;
    return;
  }
  const { decisions, problems } = parseDecisions(readDecisionFiles(repoRoot, parts), parts);
  if (problems.length) {
    console.error(`Can't build the decision index:\n\n  ${problems.join("\n  ")}`);
    process.exitCode = 1;
    return;
  }
  console.log(formatDecisionIndex(decisions, { area }));
}

if (import.meta.main) main();
