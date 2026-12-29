# Look at the folder and its GitHub repo

Done when: the user knows what was found, and which path is followed.

`look-at-folder.mjs` prints facts, each with what it's based on. Go through the sections below in order, until one stops the skill or sends you to another file. Tell the user the result in plain words, without the JSON.

## An unfinished setup

- **`unfinishedSetup` is `yes`:** say what's done and what's left, and offer to continue. If the user agrees, follow `<skill>/steps/continue-setup.md`. If not, stop, and say that deleting `project-setup-plan.md` makes the skill start over.
- **`unknown`:** show what the file holds, and ask what it is.

## What stops the skill

In each of these cases, explain, change nothing, and stop:

| Found | What to say |
|---|---|
| `git.isRepo` or `git.hasCommits` is `unknown` | Git can't use the folder's repo, and why |
| `gitHub.isConnected` is `no`, and a remote isn't on github.com | The skill works only with GitHub. It creates PRs, checks and rules there, and doesn't support GitLab, Bitbucket or other hosts |
| `gitHub.isPrivate` is `yes` | The skill supports only public repos, since a free GitHub account can't require checks on a private one |
| `gitHub.defaultBranchIsMain` is `no` | The skill supports only repos whose default branch is `main` |
| Either of those two is `unknown` because GitHub couldn't be reached or didn't find the repo | What failed, and to try again once it's fixed |

An empty GitHub repo has no default branch yet, so `defaultBranchIsMain` is `unknown`. That's fine: go on.

If `gitHub.isConnected` is `unknown` because of several remotes, ask which one is the project's GitHub repo, and check it as in "Check a repo that isn't connected".

## Application code

- **`applicationCode` is `yes`:** follow `<skill>/steps/fit-check.md`. The rest of this file is only for a new project.
- **`unknown`:** say which files make it unclear, and ask whether they belong to an application.
- **`no`:** it's a new project. Go on below.

If `git.isInsideAnotherRepo` is `yes` and the folder isn't a repo itself, ask whether this is a project of its own. If it belongs to the outer repo, ask the user to start the skill in that repo's root, and stop.

## The folder's own commits

If `git rev-parse --verify --quiet HEAD` finds a commit:

- **On a branch other than `main`:** if there's also a `main`, ask the user to switch to it, and stop. If there's none, the plan renames the branch to `main`.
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
gh repo view <owner>/<name> --json nameWithOwner,visibility,defaultBranchRef
```

Stop if `visibility` isn't `PUBLIC`, or the default branch has a name other than `main`. An empty name means an empty repo: there's nothing to clone or compare, and the plan connects it.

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
   git -C "<clone>" fetch --quiet "$PWD" HEAD && git -C "<clone>" merge-base --is-ancestor origin/main FETCH_HEAD
   ```

   If this fails, run `git -C "<clone>" merge-base origin/main FETCH_HEAD`. If it finds no common commit, stop, and explain that joining two unrelated histories is risky. If it finds one, the folder is behind: ask the user to bring it up to date, and stop.
3. List what differs:

   ```bash
   diff -rq --exclude=.git --exclude=.DS_Store . "<clone>"
   ```

   Tell the user which files are only in the folder, only in the repo, or different. For a different file, say briefly how. The user decides about each one in the plan.

Keep the clone for steps 5 and 6. If the skill stops before the plan is saved, delete it, and only it.

## The message

Say in a few lines what's in the folder, which GitHub repo it uses or that there's none yet, and what comes next. Go on with `<skill>/steps/4-interview.md`.
