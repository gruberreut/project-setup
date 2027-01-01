# Connect the folder to its GitHub repo

Done when: the repo can be used, and the user knows what differs from the folder, or the skill stopped. Then go back to the place in step 3 that sent you here, and go on from there.

## Check a repo that isn't connected

If the address isn't on github.com, stop: the skill works only with GitHub. Otherwise look the repo up before cloning anything:

```bash
gh repo view <owner>/<name> --json nameWithOwner,visibility,defaultBranchRef,viewerPermission
```

If this fails, say what GitHub answered, and ask for the right address or stop. If `visibility` isn't `PUBLIC`, or the default branch has a name other than `main`, stop: the skill supports only public repos whose default branch is `main`. The user can change either in the repo's settings on GitHub. Before making a repo public, they must check every file and old commit for secrets and anything private. An empty name means an empty repo: there's nothing to clone or compare, and the plan connects it.

If `viewerPermission` is `MAINTAIN`, `WRITE`, `TRIAGE` or `READ`, the user isn't an admin: follow "Admin rights" in `<skill>/steps/3-look-at-folder.md` before you clone or compare anything. An empty repo has no application, so stop there. If the permission is missing or is anything else but `ADMIN`, say so and ask.

If the repo has commits:

- **The folder is empty:** offer to clone the repo into it, with `gh repo clone <owner>/<name> .`. This changes the folder before the plan, so it needs its own OK. Then run `look-at-folder.mjs` again, and start step 3 over. If git refuses because of a hidden file, such as `.DS_Store`, compare instead.
- **The folder has files:** compare.

## Compare the folder with the repo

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
