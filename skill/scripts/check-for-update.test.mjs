import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

const TIME_LIMIT = "TIME_LIMIT_IN_SECONDS=15";
/** Keeps the developer's own git and ssh settings out of the test. */
const { GIT_SSH, GIT_SSH_COMMAND, GIT_ASKPASS, SSH_ASKPASS, ...ownEnv } = process.env;
const CLEAN_ENV = { ...ownEnv, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" };

const addExecutable = (file, body) => writeFileSync(file, `#!/bin/sh\n${body}\n`, { mode: 0o755 });

/** The skill's repo with one commit, a clone of it whose path has a space, and the link that installs it. */
function installSkill(t) {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "check-for-update-")));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const repo = path.join(root, "repo");
  const clone = path.join(root, "my clone");
  const skill = path.join(root, "home/.claude/skills/project-setup");
  const git = (folder, ...args) =>
    execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", ...args], { cwd: folder, env: CLEAN_ENV, stdio: "pipe", encoding: "utf8" });

  mkdirSync(path.join(repo, "skill/scripts"), { recursive: true });
  for (const file of ["check-for-update.sh", "run-with-time-limit.sh"]) copyFileSync(path.join(import.meta.dirname, file), path.join(repo, "skill/scripts", file));
  git(repo, "init", "--quiet", "-b", "main");
  git(repo, "add", ".");
  git(repo, "commit", "--quiet", "-m", "First version");
  git(root, "clone", "--quiet", repo, clone);
  mkdirSync(path.dirname(skill), { recursive: true });
  symlinkSync(path.join(clone, "skill"), skill);

  return {
    root,
    clone,
    skill,
    git,
    release: () => git(repo, "commit", "--quiet", "--allow-empty", "-m", "Next version"),
    /** Asynchronous, so that a server in the test can answer. */
    check: (env = {}) =>
      new Promise((resolve) => {
        execFile("bash", [path.join(skill, "scripts/check-for-update.sh")], { cwd: root, env: { ...CLEAN_ENV, ...env } }, (error, stdout, stderr) => resolve({ status: error?.code ?? 0, stdout, stderr }));
      }),
  };
}

const assertCannotCheck = ({ status, stdout, stderr }, reason) => {
  assert.deepEqual([status, stderr], [0, ""]);
  assert.match(stdout, new RegExp(`^Couldn't check for a newer version[^\\n]*${reason}[^\\n]*\\n$`));
};

test("says nothing when the skill is current, whatever the clone's branch and changes", async (t) => {
  const { check, clone, git } = installSkill(t);
  assert.deepEqual(await check(), { status: 0, stdout: "", stderr: "" });
  git(clone, "switch", "--quiet", "-c", "own-work");
  git(clone, "commit", "--quiet", "--allow-empty", "-m", "Own work");
  writeFileSync(path.join(clone, "unfinished.txt"), "");
  assert.deepEqual(await check(), { status: 0, stdout: "", stderr: "" });
});

test("names the command that updates to a newer version, and doesn't run it", async (t) => {
  const { check, release, clone, git } = installSkill(t);
  const installed = git(clone, "rev-parse", "HEAD");
  release();
  const { status, stdout, stderr } = await check();
  assert.deepEqual([status, stderr], [0, ""]);
  assert.match(stdout, /newer version/);
  assert.equal(git(clone, "rev-parse", "HEAD"), installed);

  const command = stdout.trim().split("\n").at(-1);
  execFileSync("bash", ["-c", command], { env: CLEAN_ENV, stdio: "pipe" });
  assert.equal(git(clone, "rev-parse", "HEAD"), git(clone, "rev-parse", "origin/main"));
  assert.equal((await check()).stdout, "");
});

test("works from a relative path, whatever CDPATH is", (t) => {
  const { clone } = installSkill(t);
  const output = execFileSync("bash", ["scripts/check-for-update.sh"], { cwd: path.join(clone, "skill"), env: { ...CLEAN_ENV, CDPATH: "." }, encoding: "utf8" });
  assert.equal(output, "");
});

test("doesn't suggest an update command that would fail", async (t) => {
  const { check, release, clone, git } = installSkill(t);
  git(clone, "commit", "--quiet", "--allow-empty", "-m", "Own work");
  release();
  const { status, stdout, stderr } = await check();
  assert.deepEqual([status, stderr], [0, ""]);
  assert.match(stdout, /^A newer version[^\n]*can't fast-forward[^\n]*\n$/);
});

test("goes on when GitHub can't be reached, or there's no main to compare with", async (t) => {
  const { check, clone, root, git } = installSkill(t);
  git(clone, "remote", "set-url", "origin", path.join(root, "gone"));
  assertCannotCheck(await check(), "git fetch failed");
  git(clone, "remote", "set-url", "origin", path.join(root, "repo"));
  git(path.join(root, "repo"), "branch", "--quiet", "-m", "main", "trunk");
  git(clone, "update-ref", "-d", "refs/remotes/origin/main");
  assertCannotCheck(await check(), "no origin/main");
});

test("stops a fetch that hangs", async (t) => {
  const { check, clone, root, git } = installSkill(t);
  const script = path.join(clone, "skill/scripts/check-for-update.sh");
  const text = readFileSync(script, "utf8");
  assert.ok(text.includes(TIME_LIMIT));
  writeFileSync(script, text.replace(TIME_LIMIT, "TIME_LIMIT_IN_SECONDS=0"));
  addExecutable(path.join(root, "slow-ssh"), "sleep 30");
  git(clone, "remote", "set-url", "origin", "ssh://example.invalid/repo");
  const start = Date.now();
  assertCannotCheck(await check({ GIT_SSH_COMMAND: path.join(root, "slow-ssh") }), "took longer");
  assert.ok(Date.now() - start < 15_000);
});

test("never compares with a repo that isn't the skill's", async (t) => {
  const { check, skill, clone, root, git } = installSkill(t);
  rmSync(skill);
  cpSync(path.join(clone, "skill"), skill, { recursive: true });
  assertCannotCheck(await check(), "isn't installed from a clone");
  git(path.join(root, "home"), "init", "--quiet");
  assertCannotCheck(await check(), "isn't installed from a clone");
});

test("tells ssh never to ask, and keeps the user's own ssh command", async (t) => {
  const { check, clone, root, git } = installSkill(t);
  git(clone, "remote", "set-url", "origin", "ssh://example.invalid/repo");
  mkdirSync(path.join(root, "my tools"));
  const usedSsh = path.join(root, "used-ssh");
  const addSsh = (name) => {
    const file = path.join(root, "my tools", name);
    addExecutable(file, `echo "${name} $*" >"${usedSsh}"; exit 1`);
    return file;
  };
  const assertUses = async (env, expected) => {
    rmSync(usedSsh, { force: true });
    assertCannotCheck(await check(env), "git fetch failed");
    assert.ok(readFileSync(usedSsh, "utf8").startsWith(expected), readFileSync(usedSsh, "utf8"));
  };

  addSsh("ssh");
  await assertUses({ PATH: `${path.join(root, "my tools")}:${process.env.PATH}` }, "ssh -o BatchMode=yes");
  await assertUses({ GIT_SSH: addSsh("from-program") }, "from-program -o BatchMode=yes");
  git(clone, "config", "core.sshCommand", `'${addSsh("from-settings")}' -i key`);
  await assertUses({ GIT_SSH: addSsh("from-program") }, "from-settings -i key -o BatchMode=yes");
  await assertUses({ GIT_SSH_COMMAND: `'${addSsh("from-environment")}' -v` }, "from-environment -v -o BatchMode=yes");
});

test("never asks for a password", async (t) => {
  const { check, clone, root, git } = installSkill(t);
  const server = createServer((request, response) => response.writeHead(401, { "WWW-Authenticate": "Basic" }).end());
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  git(clone, "remote", "set-url", "origin", `http://127.0.0.1:${server.address().port}/repo`);
  const asked = path.join(root, "asked");
  const helperSettings = path.join(root, "helper-settings");
  addExecutable(path.join(root, "ask"), `touch "${asked}"`);
  addExecutable(path.join(root, "helper"), `echo "$GIT_TERMINAL_PROMPT $GCM_INTERACTIVE" >"${helperSettings}"`);
  git(clone, "config", "core.askPass", path.join(root, "ask"));
  git(clone, "config", "credential.helper", path.join(root, "helper"));
  assertCannotCheck(await check({ SSH_ASKPASS: path.join(root, "ask"), NO_PROXY: "127.0.0.1" }), "git fetch failed");
  assert.equal(existsSync(asked), false);
  assert.equal(readFileSync(helperSettings, "utf8"), "0 never\n");
});
