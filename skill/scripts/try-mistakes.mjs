#!/usr/bin/env node
// Shows that a project's checks and git hooks fail when they should. Makes one mistake after
// another in a temporary copy of the project's last commit, and lists each one that wasn't
// caught for the right reason. The project itself never changes, and the copy's origin is a
// local repo, so nothing reaches GitHub. The copy is deleted at the end.
//
// Usage: node try-mistakes.mjs <project> [--typescript <kind>:<folder>]... [--only <part>]... [--own-mistakes <file>]
//   --typescript    a part made from the TypeScript preset, as in copy-files.mjs. Its mistakes
//                   are known: see preset-mistakes.mjs.
//   --only          run only this part's commands, not every part's
//   --own-mistakes  a file with mistakes for other tools, as JSON. It can be in the project, but
//                   never in git:
//     { "install": ["<command that installs packages>"],
//       "mistakes": [{ "part": "<name>", "what": "<tool>", "file": "<path in the part's folder>",
//                      "text": "<the whole file>", "command": "check-fast.sh" or "check-all.sh",
//                      "caughtBy": "<text that only this tool prints about this mistake>" }] }
// Exit 0: every mistake was caught, if --only is used in the parts it names. Exit 1: one
// wasn't, one is still to try, or something couldn't run. The output says which.
import "../project-files/scripts/require-node-version.mjs";
import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseArgs, stripVTControlCharacters } from "node:util";
import { SHARED_FOLDER as SHARED_DECISIONS } from "../project-files/scripts/decisions/decision-records.mjs";
import { decisionsFolderOf, readProcessSettingsOrExit } from "../project-files/scripts/process-settings.mjs";
import { parsePresetParts } from "./copy-files.mjs";
import { listPresetMistakes } from "./preset-mistakes.mjs";

const TYPESCRIPT_PRESET = path.join(import.meta.dirname, "../typescript");
const FAST = "check-fast.sh";
const ALL = "check-all.sh";
const PROCESS_CHECKS = "scripts/check-process.sh";
const LINTER_SETTINGS = ["eslint.config.js", ".stylelintrc.json"];
const WORKFLOW = ".github/workflows/pr-checks.yml";

/** The environment without what would point git at another repo than the folder it runs in. */
const ENV = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_(?:DIR|WORK_TREE|INDEX_FILE|COMMON_DIR|OBJECT_DIRECTORY|NAMESPACE|PREFIX)$/.test(name)));

const running = new Set();

/**
 * @param canLeaveService whether the command can start a service and end: the service is then
 * stopped with everything else, at the end
 * @returns { passed, output }. Throws if the command never ran or was stopped.
 */
function start(cwd, command, args, { canLeaveService = false } = {}) {
  return new Promise((resolve, reject) => {
    // A process group of its own, so that what it started can be stopped with it.
    const child = spawn(command, args, { cwd, env: ENV, detached: true, stdio: ["ignore", "pipe", "pipe"] });
    running.add(child);
    let output = "";
    for (const stream of [child.stdout, child.stderr]) stream.setEncoding("utf8").on("data", (text) => (output += text));
    child.on("error", (error) => reject(new Error(`${command} couldn't run: ${error.message}`)));
    const finish = (status, signal) => {
      if (!canLeaveService || !hasProcesses(child.pid)) running.delete(child);
      if (signal) reject(new Error(`${command} was stopped by ${signal}`));
      else resolve({ passed: status === 0, output: stripVTControlCharacters(output) });
    };
    child.on("close", finish);
    // "close" doesn't come while a service holds the output. Half a second is for the last of it.
    if (canLeaveService) child.on("exit", (...result) => setTimeout(finish, 500, ...result));
  });
}

const run = (cwd, command, ...args) => start(cwd, command, args);

/** Whether anything is left of a process group. */
function hasProcesses(groupId) {
  try {
    return process.kill(-groupId, 0);
  } catch {
    return false;
  }
}

const lastLines = (output) =>
  output
    .trimEnd()
    .split("\n")
    .slice(-15)
    .map((line) => `      ${line}`)
    .join("\n");

/** For what has to work before a mistake can prove anything. */
async function mustPass(why, cwd, command, ...args) {
  const { passed, output } = await run(cwd, command, ...args);
  if (!passed) throw new Error(`${why}:\n    ${[command, ...args].join(" ")}\n${lastLines(output)}`);
  return output;
}

const isIn = (output, expected) => (typeof expected === "string" ? output.includes(expected) : expected.test(output));

/** @returns undefined when the mistake was caught, and otherwise what happened instead */
function findProblem({ passed, output }, expectations) {
  if (passed) return "nothing stopped it";
  const missing = expectations.find((expected) => !isIn(output, expected));
  return missing && `it failed, but without saying ${missing}. Its output ends with:\n${lastLines(output)}`;
}

/** What the linters say about one file: its path on a line, then its problems, indented. */
const findingsFor = (output, file) =>
  output
    .split(/^(?=\S)/m)
    .filter((block) => block.split("\n", 1)[0].endsWith(file))
    .join("");

/** Writes a file, and returns a function that undoes it. */
function writeMistake(file, text) {
  const original = existsSync(file) ? readFileSync(file) : undefined;
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
  return () => (original === undefined ? rmSync(file) : writeFileSync(file, original));
}

/** @returns [{ what, problem }] */
async function tryPartMistakes(copy, { folder }, { oneAtATime, together }) {
  const at = (file) => path.join(copy, folder, file);
  const results = [];
  for (const { what, file, text, command = FAST, caughtBy, advice } of oneAtATime) {
    const undo = writeMistake(at(file), text);
    const result = await run(copy, at(command));
    let problem = findProblem(result, advice ? [caughtBy, advice] : [caughtBy]);
    if (!problem && command === ALL) {
      const fast = await run(copy, at(FAST));
      if (!fast.passed) problem = `${FAST} already stops this mistake, so it shows nothing about what only ${ALL} runs:\n${lastLines(fast.output)}`;
    }
    results.push({ what: `${what} (${command})`, problem });
    undo();
  }
  // CI runs only check-all.sh.
  const fastMistake = oneAtATime.find(({ command = FAST }) => command === FAST);
  if (fastMistake) {
    const undo = writeMistake(at(fastMistake.file), fastMistake.text);
    results.push({ what: `${fastMistake.what} (${ALL}, which has to run ${FAST})`, problem: findProblem(await run(copy, at(ALL)), [fastMistake.caughtBy]) });
    undo();
  }
  if (together.length === 0) return results;

  // The linters report by file, so one run shows all of these.
  const undos = together.map(({ file, text }) => writeMistake(at(file), text));
  const { passed, output } = await run(copy, at(FAST));
  for (const { what, file, caughtBy } of together) {
    const findings = findingsFor(output, file);
    const caught = !passed && isIn(findings, caughtBy);
    results.push({ what: `${what} (${file})`, problem: caught ? undefined : `${FAST} didn't say ${caughtBy} about this file${findings && `. It said:\n${lastLines(findings)}`}` });
  }
  for (const undo of undos) undo();
  return results;
}

/** @returns { mistakes, skipped }, for what the project has: it can lack a check that it declined */
function listProcessMistakes(copy, parts, allParts, files) {
  const read = (file) => readFileSync(path.join(copy, file), "utf8");
  const decisionFolders = [SHARED_DECISIONS, ...allParts.map(decisionsFolderOf)];
  const record = files.find((file) => decisionFolders.includes(path.posix.dirname(file)) && /\/\d{4}-[^/]*\.md$/.test(file) && /^Status:/m.test(read(file)));
  const designCheck = "scripts/check-design-docs.mjs";
  // An earlier version of the skill copied one without this check.
  const checksDesignRecords = files.includes(designCheck) && read(designCheck).includes("Decision records");
  const mistakes = [
    { what: "a guide that names a missing file", check: "check-doc-paths.mjs", file: "AGENTS.md", change: (text) => `${text}\nSee \`guidelines/GONE.md\`.\n`, caughtBy: ["guidelines/GONE.md"] },
    { what: "a decision record without its status", check: "decisions/check-decisions.mjs", file: record, change: (text) => text.replace(/^Status:.*\n/m, ""), caughtBy: [`${record}: needs a line "Status:`] },
    { what: "a badly named task file", check: "tasks/check-tasks-consistency.mjs", file: "tasks/tech/mistake.md", change: () => "# Mistake\n", caughtBy: ["tech/mistake.md: the file name isn't"] },
    {
      what: "an approved design without its fixed lines",
      check: "check-design-docs.mjs",
      file: "documentation/techDesign/mistake/hld.md",
      change: () => "# Mistake\n\n\n\nStatus: approved\n",
      caughtBy: [`mistake/hld.md: line 3 isn't "Tracked in`, ...(checksDesignRecords ? [`line 7 isn't "Decision records`] : [])],
    },
    ...parts.map(({ name }) => ({
      what: `a CI job that can't block a merge: ${name}`,
      check: "check-ci-jobs.mjs",
      file: WORKFLOW,
      change: (text) => {
        const finalJob = text.search(/^ {2}all-checks-passed:/m);
        return text.slice(0, finalJob) + text.slice(finalJob).replace(/^( {4}needs: \[)(.*)\]/m, (_, start, names) => `${start}${names.split(",").filter((it) => it.trim() !== name).join(",").trim()}]`);
      },
      caughtBy: [`"${name}" is missing from the "needs"`],
    })),
  ];
  const skipped = [];
  if (files.includes(designCheck) && !checksDesignRecords) skipped.push(`process checks: an approved design without its "Decision records" line: the project's ${designCheck} doesn't check that line`);
  const possible = mistakes.filter(({ what, check, file }) => {
    const reason = !files.includes(`scripts/${check}`) ? `the project has no scripts/${check}` : !file && "the project has no decision record";
    if (reason) skipped.push(`process checks: ${what}: ${reason}`);
    return !reason;
  });
  return {
    mistakes: possible.map(({ what, file, change, caughtBy }) => ({ what, file, text: change(files.includes(file) ? read(file) : ""), caughtBy })),
    skipped,
  };
}

/**
 * The lines that no known mistake covers: all lines of a part's two commands, or what was added
 * to the preset's commands and linter settings.
 */
function listUnknownCommands(copy, { folder, kind }) {
  // A missing command is reported when it's run.
  const linesOf = (file) =>
    (existsSync(file) ? readFileSync(file, "utf8") : "")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line && !/^(?:#|\/\/)/.test(line));
  const files = [FAST, ALL, ...(kind ? LINTER_SETTINGS : [])];
  return files.flatMap((file) => {
    const presetLines = kind ? linesOf(path.join(TYPESCRIPT_PRESET, kind, file.replace(/^\./, "dot-"))) : [];
    return linesOf(path.join(copy, folder, file))
      .filter((line) => !presetLines.includes(line))
      .map((line) => `${file}: ${line}`);
  });
}

/** @returns { install, mistakes }. Throws on anything it doesn't recognize, so that a typo can't leave a mistake out. */
export function parseOwnMistakes(json, parts) {
  const isText = (value) => typeof value === "string" && value.trim() !== "";
  const { install = [], mistakes = [], ...unknown } = JSON.parse(json);
  if (Object.keys(unknown).length) throw new Error(`--own-mistakes: unknown key "${Object.keys(unknown)[0]}"; use install and mistakes`);
  if (!Array.isArray(install) || !install.every(isText)) throw new Error("--own-mistakes: install isn't a list of commands");
  if (!Array.isArray(mistakes)) throw new Error("--own-mistakes: mistakes isn't a list");
  for (const [index, mistake] of mistakes.entries()) {
    const fail = (message) => {
      throw new Error(`--own-mistakes: mistakes[${index}]: ${message}`);
    };
    for (const key of Object.keys(mistake)) if (!["part", "what", "file", "text", "command", "caughtBy"].includes(key)) fail(`unknown key "${key}"`);
    for (const key of ["part", "what", "file", "caughtBy"]) if (!isText(mistake[key])) fail(`needs "${key}"`);
    if (typeof mistake.text !== "string") fail('needs "text"');
    if (!parts.some(({ name }) => name === mistake.part)) fail(`no part "${mistake.part}" is tried; use ${parts.map(({ name }) => name).join(", ")}`);
    if (![FAST, ALL].includes(mistake.command)) fail(`the command isn't ${FAST} or ${ALL}`);
    if (path.isAbsolute(mistake.file) || path.normalize(mistake.file).startsWith("..")) fail("the file isn't inside the part's folder");
  }
  return { install, mistakes };
}

/** A clone of the project's last commit. Its origin is a repo next to it, whose main is that commit. */
async function makeCopy(projectRoot, folder) {
  const remote = path.join(folder, "github.git");
  const copy = path.join(folder, "project");
  const why = "The project couldn't be copied";
  await mustPass(why, folder, "git", "init", "--quiet", "--bare", "-b", "main", remote);
  // Git's own cleanup runs in the background, and could still write there while the copy is deleted.
  await mustPass(why, remote, "git", "config", "maintenance.auto", "false");
  await mustPass(why, remote, "git", "config", "receive.autoGc", "false");
  await mustPass(why, remote, "git", "fetch", "--quiet", projectRoot, "HEAD:refs/heads/main");
  await mustPass(why, folder, "git", "clone", "--quiet", "--config", "maintenance.auto=false", remote, copy);
  // Only here, so that no mistake waits for a passphrase or needs the user's name.
  for (const [name, value] of [["user.name", "Trial"], ["user.email", "trial@example.com"], ["commit.gpgsign", "false"]]) await mustPass(why, copy, "git", "config", name, value);
  return { copy, remote };
}

async function installPackages(copy, parts, commands) {
  const why = "The packages couldn't be installed in the copy";
  for (const folder of ["", ...parts.map((part) => part.folder)]) {
    if (existsSync(path.join(copy, folder, "package-lock.json"))) await mustPass(why, path.join(copy, folder), "npm", "ci", "--prefer-offline", "--no-audit", "--no-fund");
  }
  for (const command of commands) {
    const { passed, output } = await start(copy, "bash", ["-c", command], { canLeaveService: true });
    if (!passed) throw new Error(`${why}:\n    ${command}\n${lastLines(output)}`);
  }
}

async function tryHooks({ copy, remote }, partMistakes) {
  const git = (...args) => run(copy, "git", ...args);
  const gitMustPass = (...args) => mustPass("Git failed in the copy", copy, "git", ...args);
  const start = (await gitMustPass("rev-parse", "HEAD")).trim();
  await gitMustPass("switch", "--quiet", "-c", "wrong-name");
  await mustPass("The commit hook blocks a commit without a mistake, so its failures prove nothing", copy, "git", "commit", "--allow-empty", "-m", "Try the hooks");
  const base = (await gitMustPass("rev-parse", "HEAD")).trim();

  // Made here, so that no key is ever in a file outside the copy.
  const fakeKey = `ghp_${randomBytes(18).toString("hex")}`;
  const commits = [
    { what: "a secret", file: "fake-key.txt", text: `token = "${fakeKey}"\n`, caughtBy: [/RuleID: +github-pat/] },
    { what: "a guide that names a missing file", file: "guidelines/MISTAKE.md", text: "See `guidelines/GONE.md`.\n", caughtBy: ["guidelines/GONE.md"] },
    ...partMistakes,
  ];
  const commitResults = [];
  for (const { what, file, text, caughtBy } of commits) {
    writeMistake(path.join(copy, file), text);
    await gitMustPass("add", "--all");
    commitResults.push({ what, problem: findProblem(await git("commit", "-m", "Mistake"), caughtBy) });
    await gitMustPass("reset", "--quiet", "--hard", base);
  }

  // Git's settings, or something that an install command did, could send the pushes elsewhere.
  const pushAddress = (await gitMustPass("remote", "get-url", "--push", "--all", "origin")).trim();
  if (pushAddress !== remote) throw new Error(`The copy would push to ${pushAddress}, not to the local repo, so the push hook wasn't tried`);
  const pushResults = [];
  const tryPush = async (what, ref, caughtBy) => {
    pushResults.push({ what, problem: findProblem(await git("push", "origin", ref), [caughtBy]) });
    // If it went through, the next push needs the old main to compare with.
    await mustPass("Git failed in the copy", remote, "git", "update-ref", "refs/heads/main", start);
    await gitMustPass("update-ref", "refs/remotes/origin/main", start);
  };
  await tryPush("a push to main", "HEAD:main", "only through a PR");
  await tryPush("a badly named branch", "wrong-name", "isn't named <type>");
  await gitMustPass("branch", "-m", "test/push-hook");
  await tryPush("a branch without a task file", "test/push-hook", "change no task file");
  await mustPass("The commit hook blocks a commit without a mistake", copy, "git", "commit", "--allow-empty", "-m", "Tasks: none — only a trial");
  const { passed, output } = await git("push", "origin", "test/push-hook");
  pushResults.push({ what: "a push without a mistake, which must go through", problem: passed ? undefined : `it was blocked:\n${lastLines(output)}` });
  return [
    { place: "commit hook", results: commitResults },
    { place: "push hook", results: pushResults },
  ];
}

/**
 * @returns { groups: [{ place, results }], stillToTry, skipped, toCompare }. toCompare holds the
 * parts with commands that only the agent knows, as { folder, commands, tried }.
 */
async function tryMistakes(projectRoot, folder, { parts, allParts, install, ownMistakes }) {
  const skipped = [];
  const toCompare = [];
  const stillToTry = [];
  const places = await makeCopy(projectRoot, folder);
  const { copy } = places;
  await mustPass("The hooks can't be turned on in the copy", copy, "scripts/setup.sh");
  await installPackages(copy, parts, install);
  await mustPass("The process checks fail without a mistake, so their failures prove nothing", copy, PROCESS_CHECKS);

  const planMistakes = (part) => {
    const own = ownMistakes.filter((mistake) => mistake.part === part.name);
    const commands = listUnknownCommands(copy, part);
    if (commands.length) toCompare.push({ folder: part.folder, commands, tried: own.map(({ what, command }) => `${what} (${command})`) });
    if (!part.kind) {
      if (!own.some(({ command }) => command === FAST)) stillToTry.push(`${part.folder}: a mistake for each tool in ${FAST}, with --own-mistakes, or --typescript if the part was made from a preset`);
      if (!own.some(({ command }) => command === ALL)) stillToTry.push(`${part.folder}: a mistake for each tool that only ${ALL} runs, such as a failing test`);
      return { oneAtATime: own, together: [] };
    }
    if (commands.length && !own.length) stillToTry.push(`${part.folder}: a mistake, with --own-mistakes, for what was added to the preset's commands or linter settings`);
    const { oneAtATime, together } = listPresetMistakes(part.kind);
    const wanted = oneAtATime.filter(({ what, unless = [] }) => {
      const allowed = unless.find(({ file, isIn: isAllowedIn }) => isAllowedIn(readFileSync(path.join(copy, part.folder, file), "utf8")));
      if (allowed) skipped.push(`${part.folder}: ${what}: ${allowed.reason}`);
      return !allowed;
    });
    return { oneAtATime: [...wanted, ...own], together };
  };
  const plans = parts.map((part) => ({ part, mistakes: planMistakes(part) }));

  const tryPart = async ({ part, mistakes }) => {
    const output = await mustPass(`${part.folder}/${ALL} fails without a mistake, so its failures prove nothing. If something isn't installed, give the command in "install"`, copy, path.join(copy, part.folder, ALL));
    await mustPass(`${part.folder}/${FAST} fails without a mistake, so its failures prove nothing`, copy, path.join(copy, part.folder, FAST));
    const unclear = ownMistakes.find((mistake) => mistake.part === part.name && output.includes(mistake.caughtBy));
    if (unclear) throw new Error(`--own-mistakes: ${part.folder} prints "${unclear.caughtBy}" without a mistake too, so it doesn't show that "${unclear.what}" was caught`);
    return { place: part.folder, results: await tryPartMistakes(copy, part, mistakes) };
  };
  // Another stack's tests can share something, such as a port, so those parts take turns.
  const groups = await Promise.all(plans.filter(({ part }) => part.kind).map(tryPart));
  for (const plan of plans.filter(({ part }) => !part.kind)) groups.push(await tryPart(plan));

  const files = (await mustPass("Git failed in the copy", copy, "git", "ls-files", "-z")).split("\0").filter(Boolean);
  const processMistakes = listProcessMistakes(copy, parts, allParts, files);
  skipped.push(...processMistakes.skipped);
  const processResults = [];
  for (const { what, file, text, caughtBy } of processMistakes.mistakes) {
    const undo = writeMistake(path.join(copy, file), text);
    processResults.push({ what, problem: findProblem(await run(copy, PROCESS_CHECKS), caughtBy) });
    undo();
  }
  groups.push({ place: "process checks", results: processResults });

  // What the checks themselves left behind isn't part of a mistake.
  await mustPass("Git failed in the copy", copy, "git", "reset", "--quiet", "--hard");
  await mustPass("Git failed in the copy", copy, "git", "clean", "-fdq");
  const partMistakes = plans.flatMap(({ part, mistakes }) => {
    const mistake = mistakes.oneAtATime.find(({ what, command = FAST }) => command === FAST && (!part.kind || what === "a type"));
    return mistake ? [{ what: `${part.folder}: ${mistake.what}`, file: path.join(part.folder, mistake.file), text: mistake.text, caughtBy: [mistake.caughtBy] }] : [];
  });
  groups.push(...(await tryHooks(places, partMistakes)));
  return { groups, stillToTry, skipped, toCompare };
}

/**
 * @param leftOut the parts that --only leaves out
 * @returns whether every mistake was tried and caught in the other parts
 */
function report({ groups, stillToTry, skipped, toCompare }, leftOut) {
  const printList = (title, lines) => lines.length && console.log(`\n${title}:\n${lines.map((line) => `  ${line}`).join("\n")}`);
  for (const { place, results } of groups) console.log(`${place}: ${results.filter(({ problem }) => !problem).length} of ${results.length} as expected`);
  const problems = groups.flatMap(({ place, results }) => results.filter(({ problem }) => problem).map(({ what, problem }) => `${place}: ${what}: ${problem}`));
  printList("NOT CAUGHT", problems);
  printList("Still to try", stillToTry);
  printList("Skipped", skipped);
  for (const { folder, commands, tried } of toCompare) {
    printList(`What ${folder} runs that this script has no mistakes for`, commands);
    console.log(`The mistakes you gave for it: ${tried.join(", ") || "none"}`);
  }
  printList("Not tried, because --only leaves them out", leftOut.map(({ folder }) => folder));
  if (problems.length || stillToTry.length) return false;
  console.log(leftOut.length ? "\nEvery mistake that was tried was caught, but not every part was tried." : "\nEvery mistake was caught.");
  if (toCompare.length) console.log(`Compare the two lists above for ${toCompare.map(({ folder }) => folder).join(", ")}: a tool without a mistake is still to try.`);
  console.log("The project didn't change, and the copy is deleted.");
  return true;
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { typescript: { type: "string", multiple: true, default: [] }, only: { type: "string", multiple: true }, "own-mistakes": { type: "string" } },
  });
  if (positionals.length !== 1 || !existsSync(positionals[0])) throw new Error("name one existing project folder");
  const projectRoot = path.resolve(positionals[0]);
  const git = (...args) => execFileSync("git", args, { cwd: projectRoot, env: ENV, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
  if (git("rev-parse", "--show-prefix").trim()) throw new Error("the project's folder isn't the root of its git repo");
  if (git("rev-parse", "--is-shallow-repository").trim() === "true") throw new Error("this clone doesn't have the whole history, so it can't be copied. Run git fetch --unshallow first");
  const ownMistakesFile = values["own-mistakes"] && path.resolve(values["own-mistakes"]);
  const ownMistakesPath = ownMistakesFile && path.relative(projectRoot, ownMistakesFile);
  const isInProject = ownMistakesPath && !ownMistakesPath.startsWith("..");
  if (isInProject && git("ls-files", "--", `:(literal)${ownMistakesPath}`)) throw new Error(`${ownMistakesPath} is in git. It's temporary, so remove it from the commit`);
  const uncommitted = git("status", "--short", "--untracked-files=all", "--", ".", ...(isInProject ? [`:(exclude,literal)${ownMistakesPath}`] : [])).trimEnd();
  if (uncommitted) throw new Error(`the mistakes are tried on the last commit, so commit these first:\n${uncommitted}`);

  const settings = readProcessSettingsOrExit(projectRoot);
  const presetParts = parsePresetParts(values.typescript);
  const unknownFolder = presetParts.find(({ folder }) => !settings.parts.some((part) => part.folder === folder));
  if (unknownFolder) throw new Error(`--typescript: scripts/process-settings.json has no part in ${unknownFolder.folder}`);
  const unknownPart = values.only?.find((name) => !settings.parts.some((part) => part.name === name));
  if (unknownPart) throw new Error(`--only: scripts/process-settings.json has no part "${unknownPart}"`);
  const parts = settings.parts
    .filter(({ name }) => !values.only || values.only.includes(name))
    .map((part) => ({ ...part, kind: presetParts.find(({ folder }) => folder === part.folder)?.kind }));
  const { install, mistakes: ownMistakes } = ownMistakesFile ? parseOwnMistakes(readFileSync(ownMistakesFile, "utf8"), parts) : { install: [], mistakes: [] };

  const folder = mkdtempSync(path.join(tmpdir(), "try-mistakes-"));
  const cleanUp = () => {
    for (const { pid } of running) {
      try {
        process.kill(-pid, "SIGKILL");
      } catch {
        // It has just ended.
      }
    }
    rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  };
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
    process.on(signal, () => {
      cleanUp();
      console.error("try-mistakes: stopped before the end, so this shows nothing yet");
      process.exit(1);
    });
  }
  try {
    const leftOut = settings.parts.filter(({ name }) => !parts.some((part) => part.name === name));
    if (!report(await tryMistakes(projectRoot, folder, { parts, allParts: settings.parts, install, ownMistakes }), leftOut)) process.exitCode = 1;
  } finally {
    cleanUp();
  }
}

if (import.meta.main) {
  try {
    await main();
  } catch (error) {
    console.error(`try-mistakes: ${error.message}`);
    process.exitCode = 1;
  }
}
