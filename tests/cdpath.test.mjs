// When CDPATH is set, `cd` looks in its folders before the current one, so a script
// started by a relative path could go on in another folder of the same name.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

const REPO = path.join(import.meta.dirname, "..");

/** The lines on which CDPATH could decide where `cd` or `pushd` goes. */
function findUnprotectedLines(script) {
  // Only at the start of a line, since in a function or a condition it might not run.
  const protectedFrom = script.search(/^unset CDPATH\b/m);
  const exposed = protectedFrom === -1 ? script : script.slice(0, protectedFrom);
  return exposed.split("\n").filter((line) => !/^\s*#/.test(line) && canGoElsewhere(line));
}

/** CDPATH doesn't apply to a path that starts with /, . or .., nor to ~, `-` or no path. */
function canGoElsewhere(line) {
  const targets = [...line.matchAll(/(?<![\w.$/-])(?:cd|pushd)(?=\s|$)(?:\s+-[-\w@]+)*\s*(?=(.*))/g)].map((match) => match[1]);
  return targets.some((target) => !/^(?:$|[;&|)~]|-(?:\s|$)|["']?(?:\/|\.\.?(?:[/"'\s;&|)]|$)))/.test(target));
}

const shellScripts = execFileSync("git", ["ls-files", "-z"], { cwd: REPO, encoding: "utf8" })
  .split("\0")
  .filter(Boolean)
  .map((file) => ({ file, text: readFileSync(path.join(REPO, file), "utf8") }))
  .filter(({ file, text }) => file.endsWith(".sh") || /^#!.*\b(?:ba|da|k|z)?sh\b/.test(text));

test("finds a cd that CDPATH can affect, and accepts a protected one", () => {
  const unprotected = [
    'cd "$(dirname "$0")/.."',
    'cd "$(dirname "$0")" || exit 1',
    'folder=$(cd "$(dirname "$0")" && pwd -P)',
    "cd scripts",
    "cd .githooks",
    'cd -P -- "$folder"',
    "cd .. && cd scripts",
    "if pushd scripts; then",
    'cd "$folder"\nunset CDPATH',
    'protect() {\n  unset CDPATH\n}\ncd "$folder"',
    '# unset CDPATH\ncd "$folder"',
  ];
  const safe = ["cd", "cd /tmp", "cd ../..", "(cd ../.. && ls)", 'cd "../$name"', "cd ./scripts", "(cd ..)", "cd -", "cd ~/dev", "# cd scripts", "abcd scripts", 'unset CDPATH # why\ncd "$folder"'];
  for (const script of unprotected) assert.equal(findUnprotectedLines(script).length, 1, script);
  for (const script of safe) assert.deepEqual(findUnprotectedLines(script), [], script);
});

test("every shell script that changes folder is protected from CDPATH", () => {
  const files = shellScripts.map(({ file }) => file);
  assert.ok(files.includes("skill/project-files/dot-githooks/pre-commit"), "scripts without .sh must be found too");
  const problems = shellScripts.flatMap(({ file, text }) => findUnprotectedLines(text).map((line) => `${file}: ${line.trim()}`));
  assert.deepEqual(problems, [], "Add `unset CDPATH` on a line of its own before the first cd");
});

// Below, each script runs in a project whose copy in CDPATH has the same folders. Its
// tools are fakes that log where and how they were called.

const placeInProject = (file) => file.replace("skill/project-files/", "").replace("skill/typescript/", "packages/").replace("dot-", ".");
const FAKE_TOOLS = ["brew", "eslint", "gh", "git", "gitleaks", "node", "prettier", "stylelint", "tsc", "vite", "vitest"];
const ARGUMENTS = { "scripts/next-number.sh": ["decision"], "scripts/scan-for-secrets.sh": ["--staged"] };

function createProjectAndCopy(t) {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "cdpath-")));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const project = path.join(root, "project");
  const copy = path.join(root, "copy");
  const tools = path.join(root, "tools");
  const log = path.join(root, "log");

  for (const { file } of shellScripts) cpSync(path.join(REPO, file), path.join(project, placeInProject(file)));
  mkdirSync(path.join(project, "node_modules"));
  writeFileSync(path.join(project, "skill/example.mjs"), ""); // for check-old-node.sh
  cpSync(project, copy, { recursive: true });

  mkdirSync(tools);
  const fake = `#!/bin/sh
echo "\${0##*/} $* (in $PWD)" >>"${log}"
case "$*" in
  *list-changed-parts*) echo packages/library ;;
  *--stdin | mktree) cat >/dev/null ;; # as git does, so that the script can finish writing
esac
`;
  for (const tool of FAKE_TOOLS) writeFileSync(path.join(tools, tool), fake, { mode: 0o755 });

  const { CDPATH, ...ownEnv } = process.env;
  return (script, env) => {
    writeFileSync(log, "");
    const { status, stdout, stderr } = spawnSync(script, ARGUMENTS[script] ?? [], {
      cwd: project,
      env: { ...ownEnv, PATH: `${tools}:${ownEnv.PATH}`, ...env },
      input: "",
      encoding: "utf8",
    });
    return { status, stdout, stderr, calls: readFileSync(log, "utf8") };
  };
}

test("each script does the same when CDPATH holds a folder of the same name", async (t) => {
  const run = createProjectAndCopy(t);
  const changesFolder = ({ text }) => text.split("\n").some((line) => !/^\s*#/.test(line) && canGoElsewhere(line));
  // The commit hook doesn't change folder, but the scripts it calls by a relative path do.
  const scripts = [...shellScripts.filter(changesFolder).map(({ file }) => placeInProject(file)), ".githooks/pre-commit"];
  for (const script of scripts) {
    await t.test(script, () => {
      const expected = run(script, {});
      assert.notEqual(expected.calls, "", `${script} called no tool, so this can't tell where it ran`);
      assert.deepEqual(run(script, { CDPATH: "../copy" }), expected);
    });
  }
});
