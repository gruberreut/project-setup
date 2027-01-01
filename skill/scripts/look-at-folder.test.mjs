import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { findApplicationCode, findUnfinishedSetup, parseGitHubRepo } from "./look-at-folder.mjs";

const PUBLIC_REPO = JSON.stringify({ nameWithOwner: "someone/app", visibility: "PUBLIC", defaultBranchRef: { name: "main" }, viewerPermission: "ADMIN" });

const addExecutable = (file, body) => writeFileSync(file, `#!/bin/sh\n${body}\n`, { mode: 0o755 });

/**
 * A folder with the given files, and a way to look at it.
 * @param options.gh the shell code of a fake GitHub CLI; null leaves it out
 */
function createFolder(t, files = [], { gh = `echo '${PUBLIC_REPO}'` } = {}) {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "look-at-folder-test-")));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const folder = path.join(root, "project");
  const tools = path.join(root, "tools");
  mkdirSync(folder);
  mkdirSync(tools);
  const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" };
  addExecutable(path.join(tools, "git"), `exec "${execFileSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).trim()}" "$@"`);
  addExecutable(path.join(tools, "ssh"), `[ "$1" = -G ] || exit 1\n[ "$3" = github-work ] && echo "hostname github.com" || echo "hostname $3"`);
  if (gh !== null) addExecutable(path.join(tools, "gh"), gh);
  const write = (file, text = "") => {
    mkdirSync(path.join(folder, path.dirname(file)), { recursive: true });
    writeFileSync(path.join(folder, file), text);
  };
  files.forEach((file) => write(file));
  return {
    root,
    folder,
    write,
    git: (...args) => execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", ...args], { cwd: folder, env, stdio: "pipe" }),
    look: (lookedAt = folder) => {
      const { status, stdout, stderr } = spawnSync(process.execPath, [path.join(import.meta.dirname, "look-at-folder.mjs"), lookedAt], { env: { ...env, PATH: tools }, encoding: "utf8" });
      assert.deepEqual([status, stderr], [0, ""]);
      return JSON.parse(stdout);
    },
  };
}

const answersOf = (facts) => Object.fromEntries(Object.entries(facts).map(([name, fact]) => [name, fact?.answer ?? fact]));

test("finds nothing in an empty folder, and leaves it empty", (t) => {
  const { folder, look } = createFolder(t);
  const facts = look();
  assert.equal(facts.folder, folder);
  assert.equal(facts.unfinishedSetup.answer, "no");
  assert.equal(facts.applicationCode.answer, "no");
  assert.deepEqual(answersOf(facts.git), { isRepo: "no", hasCommits: "no", isInsideAnotherRepo: "no" });
  assert.deepEqual(answersOf(facts.gitHub), { isConnected: "no" });
  assert.deepEqual(readdirSync(folder), []);
});

test("stops without exactly one existing folder", (t) => {
  const { folder } = createFolder(t, ["README.md"]);
  for (const args of [[], [folder, folder], [path.join(folder, "gone")], [path.join(folder, "README.md")]]) {
    const { status, stderr } = spawnSync(process.execPath, [path.join(import.meta.dirname, "look-at-folder.mjs"), ...args], { encoding: "utf8" });
    assert.deepEqual([status, stderr], [1, "look-at-folder: name one existing folder\n"]);
  }
});

test("finds a saved plan with an unticked step", (t) => {
  const { look, write } = createFolder(t);
  write("project-setup-plan.md", "# Plan\n\n## Steps\n\n- [x] Copy\n- [ ] Push\n");
  const { unfinishedSetup, applicationCode } = look();
  assert.equal(unfinishedSetup.answer, "yes");
  assert.match(unfinishedSetup.basis, /1 of 2 steps.*Push/);
  assert.equal(applicationCode.answer, "no");
});

test("counts only the checklist of steps in a plan", () => {
  const answer = (text) => findUnfinishedSetup(text).answer;
  assert.equal(answer("## Steps\n\n### Local\n1. [x] Copy\r\n- [X] Push\n\n## To clean up\n- [ ] A temporary clone\n"), "no");
  assert.equal(answer("## Files\n- [ ] README.md\n\n## 5. Steps\n- [x] Copy\n  - [ ] A smaller step\n"), "yes");
  assert.equal(answer("## Steps\n```\n- [ ] An example\n```\n- [x] Copy\n"), "no");
  assert.equal(answer("## Steps\n- [x] Copy\n````\n```\n````\n- [ ] Push\n"), "yes");
  assert.equal(answer("## Steps\n- [x] Copy\n~~~\n```\n~~~\n- [ ] Push\n"), "yes");
  assert.equal(answer("## Files\n- [ ] README.md\n"), "unknown");
  assert.equal(answer(""), "unknown");
});

test("tells application code from documents and settings", () => {
  const answer = (...files) => findApplicationCode(files).answer;
  assert.equal(answer("package.json", "src/index.ts"), "yes");
  assert.equal(answer("api/pyproject.toml", "api/main.py", "README.md"), "yes");
  assert.equal(answer("App.xcodeproj/project.pbxproj", "App/Main.swift"), "yes");
  assert.equal(answer("README", "LICENSE", "LICENSE-MIT", "documentation/hld.md", "tasks/1-login.md", "mockup.png", ".gitignore", ".github/workflows/checks.yml", ".claude/hooks/remind.mjs"), "no");
  assert.equal(answer("package.json", "README.md"), "unknown");
  assert.equal(answer("package.json", "eslint.config.js"), "unknown");
  assert.equal(answer("backup.sh", "notes.txt"), "unknown");
  assert.equal(answer("data.json"), "unknown");
  assert.equal(answer("Makefile"), "unknown");
  assert.equal(answer("README.md", "authors.py"), "unknown");
  assert.equal(answer("package.json", "src/authors.ts"), "yes");
  assert.equal(answer("other-repo/"), "unknown");
  assert.equal(answer("README.md", ".claude/worktrees/other-branch/"), "no");
});

test("names a few example files", () => {
  assert.match(findApplicationCode(["go.mod", "a.go", "b.go", "c.go", "d.go"]).basis, /\(go\.mod\).*\(a\.go, b\.go, c\.go and 1 more\)/);
});

test("leaves out dependencies and ignored files, with and without git", (t) => {
  const { look, write, git } = createFolder(t, ["README.md", "node_modules/x/package.json", "node_modules/x/index.js", "app/vendor/y/go.mod", "app/vendor/y/y.go", "out/package.json", "out/index.js"]);
  write(".gitignore", "out/\n");
  assert.equal(look().applicationCode.answer, "no");
  git("init", "--quiet");
  assert.equal(look().applicationCode.answer, "no");
  git("add", "--force", "node_modules");
  assert.equal(look().applicationCode.answer, "no");
  write("package.json");
  write("index.js");
  assert.equal(look().applicationCode.answer, "yes");
});

test("doesn't count a deleted file, and asks about a repo inside the folder", (t) => {
  const { folder, look, git } = createFolder(t, ["go.mod", "main.go"]);
  git("init", "--quiet");
  git("add", ".");
  for (const file of ["go.mod", "main.go"]) rmSync(path.join(folder, file));
  assert.equal(look().applicationCode.answer, "no");
  git("init", "--quiet", "nested");
  const { applicationCode } = look();
  assert.equal(applicationCode.answer, "unknown");
  assert.match(applicationCode.basis, /nested\//);
});

test("asks about a folder it can't read", { skip: process.getuid() === 0 && "root can read everything" }, (t) => {
  const { folder, look, git } = createFolder(t, ["README.md", "app/go.mod", "app/main.go"]);
  const lookWithoutAccess = () => {
    chmodSync(path.join(folder, "app"), 0o000);
    const { applicationCode } = look();
    chmodSync(path.join(folder, "app"), 0o755); // or the test's folder can't be deleted
    return applicationCode;
  };
  const withoutGit = lookWithoutAccess();
  git("init", "--quiet");
  for (const { answer, basis } of [withoutGit, lookWithoutAccess()]) {
    assert.equal(answer, "unknown");
    assert.match(basis, /app\//);
  }
});

test("sees the files of a folder that a repo around it ignores", (t) => {
  const { root, folder, look } = createFolder(t, ["go.mod", "main.go"]);
  execFileSync("git", ["init", "--quiet", root]);
  writeFileSync(path.join(root, ".gitignore"), "*\n");
  const facts = look();
  assert.equal(facts.applicationCode.answer, "yes");
  assert.deepEqual(answersOf(facts.git), { isRepo: "no", hasCommits: "no", isInsideAnotherRepo: "yes" });
  assert.equal(facts.gitHub.isConnected.answer, "no");
  assert.ok(facts.git.isInsideAnotherRepo.basis.endsWith(root));

  execFileSync("git", ["init", "--quiet", folder]);
  assert.deepEqual(answersOf(look().git), { isRepo: "yes", hasCommits: "no", isInsideAnotherRepo: "yes" });
});

test("follows a link to the folder", (t) => {
  const { root, folder, look, git } = createFolder(t);
  git("init", "--quiet");
  git("commit", "--quiet", "--allow-empty", "-m", "First");
  const otherRepo = path.join(root, "other-repo");
  execFileSync("git", ["init", "--quiet", otherRepo]);
  symlinkSync(folder, path.join(otherRepo, "link"));
  assert.deepEqual(answersOf(look(path.join(otherRepo, "link")).git), { isRepo: "yes", hasCommits: "yes", isInsideAnotherRepo: "no" });
});

test("doesn't take a damaged repo for no repo", (t) => {
  const { folder, look, git } = createFolder(t);
  git("init", "--quiet");
  rmSync(path.join(folder, ".git/HEAD"));
  const facts = look();
  assert.deepEqual(answersOf(facts.git), { isRepo: "unknown", hasCommits: "unknown", isInsideAnotherRepo: "unknown" });
  assert.equal(facts.gitHub.isConnected.answer, "unknown");
});

test("recognizes a repo on GitHub by its address", () => {
  const resolve = (host) => (host === "github-work" ? "github.com" : host);
  for (const url of [
    "https://github.com/someone/app.git",
    "https://x:secret@github.com/someone/app",
    "git@github.com:someone/app.git",
    "ssh://git@ssh.github.com:443/someone/app.git",
    "git@github-work:someone/app.git",
    "https://GitHub.com/someone/app/",
  ]) {
    assert.equal(parseGitHubRepo(url, resolve), "someone/app", url);
  }
  for (const url of ["https://gitlab.com/someone/app", "git@gitlab.com:someone/app.git", "https://github.com.example.com/someone/app", "https://github-work/someone/app", "/srv/github.com/app", "https://github.com/someone"]) {
    assert.equal(parseGitHubRepo(url, resolve), null, url);
  }
});

function connect(t, remoteUrl, gh) {
  const created = createFolder(t, [], { gh });
  created.git("init", "--quiet");
  created.git("remote", "add", "origin", remoteUrl);
  return created;
}

test("asks GitHub about the connected repo", (t) => {
  const { gitHub } = connect(t, "git@github-work:someone/app.git", `[ "$3" = https://github.com/someone/app ] && echo '${PUBLIC_REPO}'`).look();
  assert.deepEqual(answersOf(gitHub), { isConnected: "yes", repo: "someone/app", isPrivate: "no", defaultBranch: "main", defaultBranchIsMain: "yes", userIsAdmin: "yes" });
});

test("reports a private repo, another default branch and an empty repo", (t) => {
  const lookWith = (details) => {
    const { gitHub } = connect(t, "https://github.com/someone/old-name", `echo '${JSON.stringify({ nameWithOwner: "someone/app", visibility: "PUBLIC", viewerPermission: "ADMIN", ...details })}'`).look();
    return answersOf(gitHub);
  };
  const connected = { isConnected: "yes", repo: "someone/app", userIsAdmin: "yes" };
  assert.deepEqual(lookWith({ visibility: "PRIVATE", defaultBranchRef: { name: "master" } }), { ...connected, isPrivate: "yes", defaultBranch: "master", defaultBranchIsMain: "no" });
  assert.equal(lookWith({ visibility: "INTERNAL", defaultBranchRef: { name: "main" } }).isPrivate, "yes");
  for (const defaultBranchRef of [null, { name: "" }]) {
    assert.deepEqual(lookWith({ defaultBranchRef }), { ...connected, isPrivate: "no", defaultBranch: null, defaultBranchIsMain: "unknown" });
  }
});

test("tells an admin of the repo from others, and doesn't guess", (t) => {
  const lookWith = (viewerPermission) => {
    const details = { nameWithOwner: "someone/app", visibility: "PUBLIC", defaultBranchRef: { name: "main" }, viewerPermission };
    return connect(t, "https://github.com/someone/app", `case "$*" in *viewerPermission*) echo '${JSON.stringify(details)}' ;; esac`).look().gitHub.userIsAdmin;
  };
  assert.equal(lookWith("ADMIN").answer, "yes");
  for (const permission of ["MAINTAIN", "WRITE", "TRIAGE", "READ"]) {
    const { answer, basis } = lookWith(permission);
    assert.equal(answer, "no");
    assert.match(basis, new RegExp(permission));
  }
  for (const permission of [undefined, null, "", "SOMETHING_NEW"]) assert.equal(lookWith(permission).answer, "unknown");
});

test("doesn't know about a repo that it can't reach or see", (t) => {
  for (const [gh, reason] of [
    ["echo 'GraphQL: Could not resolve to a Repository' >&2; exit 1", /Could not resolve/],
    ["echo 'not JSON'", /JSON/],
    [null, /isn't installed/],
  ]) {
    const { gitHub } = connect(t, "https://github.com/someone/app", gh).look();
    assert.deepEqual(answersOf(gitHub), { isConnected: "yes", repo: "someone/app", isPrivate: "unknown", defaultBranchIsMain: "unknown", userIsAdmin: "unknown" });
    assert.match(gitHub.isPrivate.basis, reason);
  }
});

test("reports a remote that isn't on GitHub, without the login in its address", (t) => {
  const { gitHub } = connect(t, "https://someone:secret@gitlab.com/someone/app").look();
  assert.deepEqual(answersOf(gitHub), { isConnected: "no", isOnAnotherHost: true });
  assert.match(gitHub.isConnected.basis, /https:\/\/gitlab\.com\/someone\/app/);
  assert.doesNotMatch(gitHub.isConnected.basis, /secret/);
});

test("uses origin, or the only remote, and doesn't guess between others", (t) => {
  const { look, git } = connect(t, "https://github.com/someone/app");
  git("remote", "add", "a-mirror", "https://gitlab.com/someone/app");
  assert.equal(look().gitHub.isConnected.answer, "yes");
  git("remote", "rename", "origin", "upstream");
  assert.equal(look().gitHub.isConnected.answer, "unknown");
  git("remote", "remove", "a-mirror");
  assert.equal(look().gitHub.isConnected.answer, "yes");
});

test("says why the skill can't go on, and what the user can do", (t) => {
  const reasonsWith = (details) => {
    const answer = JSON.stringify({ ...JSON.parse(PUBLIC_REPO), ...details });
    return connect(t, "https://github.com/someone/app", `echo '${answer}'`).look().stopReasons;
  };
  const whysOf = (reasons) => reasons.map(({ why }) => why).join("\n");
  assert.deepEqual(reasonsWith({}), []);
  assert.deepEqual(reasonsWith({ defaultBranchRef: null }), []); // an empty repo
  assert.deepEqual(reasonsWith({ viewerPermission: "READ" }), []); // depends on the path
  assert.match(whysOf(reasonsWith({ visibility: "PRIVATE", defaultBranchRef: { name: "master" } })), /public repos[^]*default branch is main/);

  const unreachable = connect(t, "https://github.com/someone/app", "echo 'no connection' >&2; exit 1").look().stopReasons;
  assert.equal(unreachable.length, 1);
  assert.match(unreachable[0].found, /no connection/);
  const elsewhere = connect(t, "https://someone:secret@gitlab.com/someone/app").look().stopReasons;
  assert.match(whysOf(elsewhere), /only with GitHub/);
  assert.doesNotMatch(JSON.stringify(elsewhere), /secret/);

  assert.deepEqual(createFolder(t).look().stopReasons, []);
  const damaged = createFolder(t);
  damaged.git("init", "--quiet");
  rmSync(path.join(damaged.folder, ".git/HEAD"));
  assert.match(whysOf(damaged.look().stopReasons), /^Git can't use/);
});
