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
  - what the app does, for whom, the MVP, what can wait, and what the app may grow into
  - each part: its name, folder and stack, what it stores or connects to, and how it's used
  - the GitHub repo as `<owner>/<name>`, whether it must be created, and whether its `main` already has commits
  - anything already decided
- **Choices:** follow `<skill>/needs.md` for each new part. Give the reason for each part's stack, including the long-run needs it was weighed against. List the tool for each need with its reason, the needs that don't apply and why, and the needs that no tool meets. Name the versions of the languages, and Node's, which every project needs: `26` if nothing calls for another. Then list, for each new part, what becomes of the rules in `<skill>/part-files/`. Read those files in full for this:
  - each rule or section that's left out, with one of these reasons: the technology has nothing that it applies to, the plan decided otherwise (say what), or it's about server data that the MVP doesn't use. That the project is still small is never a reason. If nothing is left out, say so. A rule that only needs other words or another number isn't left out: say what changes, such as another main screen size
  - the rules for server data: included, in the task that introduces it (name the task), or left out because no task does
  - the rules that get an automatic check, and those that stay in the guide only because the linter can't check them, as `<skill>/needs.md` says

  Then list the decision records to write: one per part on its stack, and one for each other choice with a real alternative, such as another main screen size than the narrow one.
- **Files:**
  - what's copied, written and changed. `<skill>/project-files/` and `<skill>/typescript/` show what can be copied
  - each file that already exists: kept, extended, moved (and where to) or replaced. Only an older version of a process script in `scripts/` can be replaced. For a file that differs from the GitHub repo's, say which version is used, or how the two are combined
  - nothing that only one editor or IDE reads, such as `.vscode/` or `.cursorrules`: the project must work the same in any of them
  - in a new project, each file with an agent's rules for one editor, such as `.cursorrules` or `.cursor/rules/`: which of its rules move to `AGENTS.md`, which are dropped because they conflict with the process, and that the file is then deleted. If the user wants to keep it, it isn't deleted. For a new part, leave such files alone. A file that something else reads too stays, such as `.github/copilot-instructions.md`, which GitHub itself uses
  - in a new project, for each file with an agent's rules that stays, other than `AGENTS.md` and `CLAUDE.md`: which of its rules are also added to `AGENTS.md`, and which conflict with the process, with the change you propose to each. If the user declines a change, the rule stays as it is
  - for each file that will be deleted, whether its current content can be restored from git after the setup: it's in a commit on GitHub's `main`, or in a local commit while GitHub's `main` has none. A local commit that was never pushed doesn't count otherwise, since the setup's PR is squashed and its branch deleted. If it can't be restored, say that deleting it can't be undone, and offer to copy it first to a folder outside the project. The plan names that folder if the user wants the copy
  - the lines for `.gitleaksignore`, from step 5
  - the gaps to fill, from the fit check, and the optional ones the user declined
  - for each approved design that gets a "Decision records" line: the exact line. Read the whole design, and apply the test for designs in § Decision Records of `<skill>/project-files/AGENTS.template.md`. Look for existing records first (`git ls-files | grep decisions/`). List each missing record, with its decision and folder, under "Choices", and write `<new>` for its number in the line. Next to the line, name the design's other decisions, which stay in the design, so that the user can check both groups. If you can't tell whether a decision reaches beyond its design, ask. Nothing else in the design changes, and it stays approved
  - if a design gets that line, or `scripts/check-design-docs.mjs` is added or replaced: that script and its test as added or replaced, and `documentation/templates/hld.md`, `documentation/templates/lld.md` and the root agent guide as extended. Without them, the next design would start without the line, and nothing would report it
- **GitHub:**
  - the settings and rules that will be changed. `7-set-up-project.md` or `7-add-part.md` says which
  - every PR that the user will see on GitHub, in order, with what it holds and what they do with it: the throwaway PR, which is closed and stays in GitHub's list of closed PRs (for a new part, only if the rules on `main` change), and the one left open for them to review and merge. For a new project, that one holds the draft design and the first tasks. If its `main` already has commits, the setup itself is a PR that they merge first
  - the first tasks in order, each with its priority and what blocks it. Each step of the MVP is a `p1` task, small enough for one PR. The first is usually the LLD of the first feature, since design comes before code. Whatever can wait is `p3`, including parts for later. A task never has a higher priority than one that blocks it. For a new part, its first feature is a `p1` task too: say where it comes in the project's own list. If a task there already covers some of the part's work, list how that task changes
  - for a new project, every idea for the app in the interview and in the folder's documents, also in a document that's kept or moved. For a new part, only the ideas in the interview, and what the documents say about that part. Go through each document again for this, instead of relying on memory. Each idea is named in a task, or listed under "Left out", at the end of this section, with the reason. Don't fold a large idea into another one's task: it gets its own, which lists its known pieces and what they depend on
- **Steps:** copy the title and the "Done when" line of every numbered section in `<skill>/steps/7-set-up-project.md`, or in `<skill>/steps/7-add-part.md` for a new part. Don't add, merge or reword steps. For a new part, leave out the throwaway PR's step unless the plan changes the rules on `main`. This is the only checklist in the plan.
- **To clean up:** the temporary clone from step 3, with its path, if there is one. Otherwise "Nothing".

## Get it approved

Show the whole plan in a message, not a summary of it. Before it, say in everyday words what the user most needs to look at: choices they didn't make themselves, needs that nothing meets, ideas and rules that are left out, what the plan says about designs they already approved, existing files that change or are deleted, and which of those can't be restored from git, what becomes public on GitHub, and which PRs they'll see there: if the plan has a throwaway PR, one that fails on purpose and is closed, to show that GitHub blocks a change that breaks something, and those that they review and merge, with what each holds. After it, ask whether they approve it.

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
