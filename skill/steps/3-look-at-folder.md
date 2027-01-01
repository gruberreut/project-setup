# Look at the folder and its GitHub repo

Done when: the user knows what was found, and which path is followed.

`look-at-folder.mjs` prints facts, each with what it's based on. Go through the sections below in order, until one stops the skill or sends you to another file. Tell the user the result in plain words, without the JSON.

## An unfinished setup

- **`unfinishedSetup` is `yes`:** say what's done and what's left, and offer to continue. If the user agrees, follow `<skill>/steps/continue-setup.md`. If not, stop. If they want to start over, explain that this means removing what the setup created too, not only `project-setup-plan.md`: otherwise its files count as existing code. Don't remove anything yourself.
- **`unknown`:** show what the file holds, and ask what it is.

## What stops the skill

`stopReasons` lists what rules this folder or its repo out, with why and what the user can do. If it isn't empty, explain all of them in one message, change nothing, and stop. Add the admin rights below if they apply too.

An empty GitHub repo has no default branch yet, so `gitHub.defaultBranchIsMain` is `unknown`. That's fine: go on without asking about it.

If `gitHub.isConnected` is `unknown` because of several remotes, ask which one is the project's GitHub repo, and check it as in `<skill>/steps/connect-repo.md`.

## Application code

- **`applicationCode` is `yes`:** follow `<skill>/steps/fit-check.md`. The rest of this file is only for a new project.
- **`unknown`:** say which files make it unclear, and ask whether they belong to an application.
- **`no`:** it's a new project. Go on below.

### Admin rights

A new project needs them: the setup changes the repo's settings and creates the rules that protect `main`, which GitHub lets only an admin do. So if `gitHub.userIsAdmin` is `no`, stop before the interview. If an organization owns the repo, the user can ask one of its admins for the Admin role. If a person owns it, only they are an admin: they can run the setup themselves. Or the user takes a repo of their own. Adding a part needs them only if the rules on `main` have to change, which the fit check looks at.

If the GitHub repo has commits, the application may be only there: the folder can be empty, behind, or on another branch. So before you stop, list the repo's files:

```bash
gh api "repos/<owner>/<name>/git/trees/main?recursive=1" --jq '.tree[].path'
```

If they include an application, with a project file such as `package.json` and source files, don't stop for this: go on below. If it's unclear, ask.

### A folder inside another repo

If `git.isInsideAnotherRepo` is `yes` and the folder isn't a repo itself, ask whether this is a project of its own. If it belongs to the outer repo, ask the user to start the skill in that repo's root, and stop.

## The folder's own commits

Don't show the contents of old commits, here or in the interview: they can hold secrets, and step 5 scans them without showing any.

The folder has commits of its own when `git.isRepo` is `yes` and `git rev-parse --verify --quiet HEAD` finds one. In a folder that's only inside another repo, that command finds the outer repo's commit, which doesn't count. If it has some:

- **On a branch other than `main`:** if there's a `main` here, or the connected repo has one on GitHub, ask the user to switch to it with `git switch main`, and stop. If the branch's PR was merged and the project has `.claude/skills/finish-pr/`, name `/finish-pr` instead, which also updates `main`. If there's no `main` in either place, the plan renames the branch to `main`.
- **Connected to a repo that has commits:** check that the folder has the latest `main`:

  ```bash
  git merge-base --is-ancestor "$(gh api repos/<owner>/<name>/commits/main --jq .sha)" HEAD
  ```

  If this fails, ask the user to update the folder with `git pull`, and stop.

## The GitHub repo

- **Connected, and the folder has commits of its own, or the GitHub repo is empty:** nothing more to do.
- **Connected, but only GitHub has commits:** follow `<skill>/steps/connect-repo.md` § Compare the folder with the repo.
- **Not connected:** ask whether the project already has a GitHub repo.
  - **No:** offer to create a public one. If the user agrees, the interview settles its name, the plan lists it, and it's created when the setup is pushed. Don't create it now. If they decline, stop: the setup needs it.
  - **Yes:** ask for its address, unless they gave it, and follow `<skill>/steps/connect-repo.md`.

## The message

Say in a few lines what's in the folder, which GitHub repo it uses or that there's none yet, and what comes next. Go on with `<skill>/steps/4-interview.md`.
