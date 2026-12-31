# Look at the folder and its GitHub repo

Done when: the user knows what was found, and which path is followed.

`look-at-folder.mjs` prints facts, each with what it's based on. Go through the sections below in order, until one stops the skill or sends you to another file. Tell the user the result in plain words, without the JSON.

## An unfinished setup

- **`unfinishedSetup` is `yes`:** say what's done and what's left, and offer to continue. If the user agrees, follow `<skill>/steps/continue-setup.md`. If not, stop. If they want to start over, explain that this means removing what the setup created too, not only `project-setup-plan.md`: otherwise its files count as existing code. Don't remove anything yourself.
- **`unknown`:** show what the file holds, and ask what it is.

## What stops the skill

In each of these cases, explain, say what the user can do, change nothing, and stop. If several apply, name them all in one message:

| Found | Why it stops | What the user can do |
|---|---|---|
| `git.isRepo` or `git.hasCommits` is `unknown` | Git can't use the folder's repo, for the reason that the script gives | Repair it, or start in a new clone |
| `gitHub.isConnected` is `no`, and a remote isn't on github.com | The skill works only with GitHub. It creates PRs, checks and rules there, and doesn't support GitLab, Bitbucket or other hosts | Move the project to a public GitHub repo and point `origin` to it, or set the project up without this skill |
| `gitHub.isPrivate` is `yes` | The skill supports only public repos, since a free GitHub account can't require checks on a private one | Make it public in its settings on GitHub. Warn that everyone can then read every file and every old commit, so they must first check these for secrets and anything private |
| `gitHub.defaultBranchIsMain` is `no` | The skill supports only repos whose default branch is `main` | Rename the branch in the repo's settings on GitHub |
| `gitHub.userIsAdmin` is `no`, and this is a new project: see "Admin rights" below before you decide | The setup changes the repo's settings and creates the rules that protect `main`. GitHub lets only an admin of the repo do that | If an organization owns the repo, ask one of its admins for the Admin role. If a person owns it, only they are an admin: they can run the setup themselves. Or use a repo of the user's own |
| `isPrivate`, `defaultBranchIsMain` or `userIsAdmin` is `unknown` because GitHub couldn't be reached or didn't find the repo | What failed | Check the connection, the address and their access, then try again |

An empty GitHub repo has no default branch yet, so `defaultBranchIsMain` is `unknown`. That's fine: go on.

If `gitHub.isConnected` is `unknown` because of several remotes, ask which one is the project's GitHub repo, and check it as in "Check a repo that isn't connected".

## Application code

- **`applicationCode` is `yes`:** follow `<skill>/steps/fit-check.md`. The rest of this file is only for a new project.
- **`unknown`:** say which files make it unclear, and ask whether they belong to an application.
- **`no`:** it's a new project. Go on below.

### Admin rights

A new project needs them, so without them, stop as in the table above, before the interview. Adding a part needs them only if the rules on `main` have to change, which the fit check looks at.

If the GitHub repo has commits, the application may be only there: the folder can be empty, behind, or on another branch. So before you stop, list the repo's files:

```bash
gh api "repos/<owner>/<name>/git/trees/main?recursive=1" --jq '.tree[].path'
```

If they include an application, with a project file such as `package.json` and source files, don't stop for this: go on below. If it's unclear, ask.

### A folder inside another repo

If `git.isInsideAnotherRepo` is `yes` and the folder isn't a repo itself, ask whether this is a project of its own. If it belongs to the outer repo, ask the user to start the skill in that repo's root, and stop.

## The folder's own commits

The folder has commits of its own when `git.isRepo` is `yes` and `git rev-parse --verify --quiet HEAD` finds one. In a folder that's only inside another repo, that command finds the outer repo's commit, which doesn't count. If it has some:

- **On a branch other than `main`:** if there's a `main` here, or the connected repo has one on GitHub, ask the user to switch to it with `git switch main`, and stop. If the branch's PR was merged and the project has `.claude/skills/finish-pr/`, name `/finish-pr` instead, which also updates `main`. If there's no `main` in either place, the plan renames the branch to `main`.
- **Connected to a repo that has commits:** check that the folder has the latest `main`:

  ```bash
  git merge-base --is-ancestor "$(gh api repos/<owner>/<name>/commits/main --jq .sha)" HEAD
  ```

  If this fails, ask the user to update the folder with `git pull`, and stop.

## The GitHub repo

- **Connected, and the folder has commits of its own, or the GitHub repo is empty:** nothing more to do.
- **Connected, but only GitHub has commits:** go to "Compare the folder with the repo".
- **Not connected:** ask whether the project already has a GitHub repo.
  - **No:** offer to create a public one. If the user agrees, the interview settles its name, the plan lists it, and it's created when the setup is pushed. Don't create it now. If they decline, stop: the setup needs it.
  - **Yes:** ask for its address, unless they gave it.

### Check a repo that isn't connected

If the address isn't on github.com, stop as in the table above. Otherwise look the repo up before cloning anything:

```bash
gh repo view <owner>/<name> --json nameWithOwner,visibility,defaultBranchRef,viewerPermission
```

If this fails, say what GitHub answered, and ask for the right address or stop. If `visibility` isn't `PUBLIC`, or the default branch has a name other than `main`, stop as in the table. An empty name means an empty repo: there's nothing to clone or compare, and the plan connects it.

If `viewerPermission` is `MAINTAIN`, `WRITE`, `TRIAGE` or `READ`, the user isn't an admin: follow "Admin rights" before you clone or compare anything. An empty repo has no application, so stop there. If the permission is missing or is anything else but `ADMIN`, say so and ask.

If the repo has commits:

- **The folder is empty:** offer to clone the repo into it, with `gh repo clone <owner>/<name> .`. This changes the folder before the plan, so it needs its own OK. Then run `look-at-folder.mjs` again, and start this file over. If git refuses because of a hidden file, such as `.DS_Store`, compare instead.
- **The folder has files:** compare.

### Compare the folder with the repo

Clone the repo to a temporary folder outside the project, and remember the path it prints:

```bash
clone="$(mktemp -d)/repo" && gh repo clone <owner>/<name> "$clone" -- --quiet && echo "$clone"
```

1. Run `look-at-folder.mjs` on the clone. If it has application code or an unfinished setup, ask the user to start the skill in a clone of that repo instead, and stop.
2. If the folder has commits of its own, check that they continue the repo's history. This writes only to the clone:

   ```bash
   git -C "<clone>" fetch --quiet "$PWD" HEAD && git -C "<clone>" merge-base origin/main FETCH_HEAD; echo "exit $?"
   git -C "<clone>" rev-parse origin/main
   ```

   - **It prints the same commit as `origin/main`:** they continue it. Go on.
   - **It prints another commit:** the folder is behind. Ask the user to bring it up to date, and stop.
   - **Exit 1, and no commit:** the two histories have nothing in common. Stop, and explain that joining them is risky. If it's the right repo, the user can clone it into a new folder, copy the files they want to keep into it without overwriting the repo's, and start the skill there.
   - **Any other exit code:** the check itself failed. Show the error, and don't draw a conclusion from it.
3. List what differs:

   ```bash
   diff -rq --exclude=.git --exclude=.DS_Store . "<clone>"
   ```

   Tell the user which files are only in the folder, only in the repo, or different. For a different file, say briefly how. The user decides about each one in the plan.

Keep the clone for steps 5 and 6. If the skill stops before the plan is saved, delete it with the temporary folder around it, and nothing else.

## The message

Say in a few lines what's in the folder, which GitHub repo it uses or that there's none yet, and what comes next. Go on with `<skill>/steps/4-interview.md`.
