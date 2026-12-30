# Plan

Done when: the user approved the plan, and it's saved.

## Write the plan

Steps 7 and 8 work only from the plan, and may run in a new session. Everything they need must be in it, so that nobody asks the interview's questions again. Use this form, with these headings in this order:

```markdown
# Setup plan: <project>

Path: new project

## Project

## Choices

## Files

## GitHub

## Steps

- [ ] 1. <title>. Done when: <…>

## To clean up

Nothing
```

- **Path:** `new project` or `new part`.
- **Project:**
  - what the app does, for whom, the MVP, and what can wait
  - each part: its name, folder and stack, what it stores or connects to, and how it's used
  - the GitHub repo as `<owner>/<name>`, whether it must be created, and whether its `main` already has commits
  - anything already decided
- **Choices:** follow `<skill>/needs.md` for each new part. List the tool for each need with its reason, the needs that don't apply and why, and the needs that no tool meets. Name the versions of the languages, and Node's, which every project needs: `26` if nothing calls for another. Then list the decision records to write: one per part on its stack, and one for each other choice with a real alternative.
- **Files:**
  - what's copied, written and changed. `<skill>/project-files/` and `<skill>/typescript/` show what can be copied
  - each file that already exists: kept, extended, moved (and where to) or replaced. Only an older version of a process script in `scripts/` can be replaced. For a file that differs from the GitHub repo's, say which version is used, or how the two are combined
  - the lines for `.gitleaksignore`, from step 5
  - the gaps to fill, from the fit check, and the optional ones the user declined
- **GitHub:**
  - the settings and rules that will be changed. `7-set-up-project.md` or `7-add-part.md` says which
  - the first tasks in order, each with its priority and what blocks it. Each step of the MVP is a `p1` task, small enough for one PR. The first is usually the LLD of the first feature, since design comes before code. Whatever can wait is `p3`, including parts for later. A task never has a higher priority than one that blocks it. For a new part, its first feature is a `p1` task too: say where it comes in the project's own list. If a task there already covers some of the part's work, list how that task changes
- **Steps:** copy the title and the "Done when" line of every numbered section in `<skill>/steps/7-set-up-project.md`, or in `<skill>/steps/7-add-part.md` for a new part. Don't add, merge or reword steps. This is the only checklist in the plan.
- **To clean up:** the temporary clone from step 3, with its path, if there is one. Otherwise "Nothing".

## Get it approved

Show the whole plan in a message, not a summary of it. Before it, say in everyday words what the user most needs to look at: defaults they didn't choose, needs that nothing meets, existing files that change, what becomes public on GitHub, and that a throwaway PR fails on purpose, to show that GitHub blocks a change that breaks something. After it, ask whether they approve it.

If they change something, show the changed sections in full and ask again. Go on only after a clear approval of the whole plan. Until then, create nothing, not even the plan's file.

## Prepare git and save it

Do this right after the approval, in this order. Skip what's already true.

1. **The repo.** If the folder isn't a repo itself, run `git init -b main`. If its branch has another name, run `git branch -m main`, which also works before the first commit.
2. **The plan's file.** Save it before anything that needs a connection, so that a failure can't lose what was approved. Keep it out of git, without a trace in `.gitignore`:

   ```bash
   exclude_file="$(git rev-parse --git-path info/exclude)"
   mkdir -p "$(dirname "$exclude_file")"
   git check-ignore --quiet project-setup-plan.md || printf '\n/project-setup-plan.md\n' >> "$exclude_file"
   ```

   Then save the approved plan, word for word, as `project-setup-plan.md` in the project's root. A finished plan from an earlier setup can be overwritten.
3. **The connection,** if the project's GitHub repo exists. Run `git remote add origin <address>`, with the address in the form the user's git uses: `gh config get git_protocol --host github.com` says `https` or `ssh`. If the repo's remote has another name, rename it with `git remote rename <name> origin`. If `origin` is already taken by another repo, ask. Then `git fetch origin`.
4. **The repo's history,** only if GitHub has commits and the folder has none of its own (`git rev-parse --verify --quiet HEAD` fails):

   ```bash
   git reset --quiet origin/main
   git ls-files -z --deleted | xargs -0 -I{} git --literal-pathspecs restore -- {}
   git branch --set-upstream-to=origin/main
   ```

   The files in the folder stay as they are, and the ones that only the repo has are added. Never use `git reset --hard` or `git checkout` here: they overwrite the user's files. Then run `git --literal-pathspecs restore <file>` only for the files where the approved plan uses the repo's version.
5. **The temporary clone** from step 3: delete it with the temporary folder around it, and nothing else. Then write "Nothing" under "To clean up".
6. **Check it.** Run `node "<skill>/scripts/look-at-folder.mjs" .`. `unfinishedSetup` must be `yes` and count every step, and `git status` must not list the plan.

Go on with step 7 of the skill.
