# Carry out the plan for a new project

Done when: every step in the saved plan is ticked.

Work only from `project-setup-plan.md`. If it doesn't answer something, decide it yourself when it's small, and otherwise ask that one question. Don't repeat the interview.

- **Take the steps in order.** Do what the plan says about each file. If the work needs something the plan doesn't allow, such as another tool or a change to an existing file, change the plan and ask for approval first.
- **Tick a step only after checking its "Done when" line,** by running the check, not from memory. If the check fails, fix the cause and check again.
- **Before making anything temporary, add a bullet to "To clean up"** that says what and where it is. Remove the bullet once it's gone. With none left, write "Nothing".
- **The plan's approval covers its commits, pushes, PRs, GitHub repo and settings.** It never covers merging a PR.
- **Never overwrite an existing file.** Before writing one, check that it isn't there.

`<skill>` is the skill's folder. Run every command from the project's root unless it says otherwise.

## 1. Copy the process files and create each part's folder

Done when: no gap is left, and `scripts/check-process.sh` passes.

If the plan says that `main` already has commits on GitHub, work on a branch from the start:

```bash
git switch -c chore/project-setup
git branch --force main origin/main   # commits that were never pushed stay on the new branch
```

### Copy the process files

1. If the plan deletes files, do this before changing any file. If it names a folder for a copy, copy them there and check that the copies are identical. Then replace each link to one of them, such as an `AGENTS.md` that links to `.cursorrules`, with a real file that has the same content.
2. Move the existing files that the plan marks as moved, and update the links to them. The checks read every file in `tasks/` and `documentation/techDesign/`, so nothing in another format can stay there: give task files the format of `tasks/README.md` now, after the copying below, and move a design doc to `documentation/` until step 8, because its format needs a task's number. Where the plan combines a file with the GitHub repo's version, do that now: `git show origin/main:<file>` prints that version.
3. Copy the rest:

   ```bash
   node <skill>/scripts/copy-files.mjs .
   ```

   Add `--replace <path>` for each script that the plan marks as replaced. Never retype a file that this copies.
4. Go through the files listed as skipped. The plan says which are kept and which are extended. To extend one, read it and the skill's version in `<skill>/project-files/`, then add what's missing without removing what the project wrote.
   - **`CLAUDE.md` is a real file:** keep its rules, and add the line `@AGENTS.md` and the skill's "Claude Code" section if they're missing.
   - **`CLAUDE.md` is a link to `AGENTS.md`,** or the reverse: keep the link. Extend the real file from the skill's `AGENTS.md`, and add the "Claude Code" section to it, without the line `@AGENTS.md`.
5. **Other files with an agent's rules:** for those that stay, add the rules that the plan names to `AGENTS.md`, and make the changes it lists. For those that it deletes, first add the rules it keeps to `AGENTS.md`. Then delete exactly the files the plan names.

### Write the project's own files

Write these before running any copied script. An existing one is extended.

- **`scripts/process-settings.json`**, with every part. Create the parts' folders first:

  ```json
  {
    "bugTaskNumber": 0,
    "parts": [{ "name": "shop", "folder": "apps/shop" }]
  }
  ```

  Use another `bugTaskNumber` only if the plan gives one. If a check later reports a path that's missing on purpose, add it under `docPathCheck.allowedMissingPaths`, as `{ "file": …, "paths": […], "reason": … }`.
- **`.nvmrc`**: the plan's Node version. Without one, `26`, which the TypeScript preset requires.
- **`.gitignore`**: what the chosen tools generate and install, `.env` files except examples, `.DS_Store` and `.claude/settings.local.json`. For TypeScript: `node_modules/`, `dist/` and `coverage/`.
- **`README.md`**: what the app does and for whom, how to set up a new clone (`scripts/setup.sh`, then each part's install command), how to run each part, and links to `AGENTS.md` and `tasks/README.md`.
- **`.gitleaksignore`**: only if the plan lists settled findings, one `<file>:<rule>:<line>` per line.
- **`documentation/ARCHITECTURE.md`**: only if several parts already share something, such as a contract between them.

### Create a part

For each part, in its folder:

- **The rule files,** `AGENTS.md`, `guidelines/CONVENTIONS.md` and, with a display, `guidelines/COMPONENTS.md`: see "Write a part's rule files".
- **`CLAUDE.md`**: the heading `# CLAUDE.md`, an empty line, then `@AGENTS.md`.
- **`ARCHITECTURE.md`**: from `documentation/templates/architecture.md`. Describe what this setup creates, not plans. Leave out the sentence about `documentation/ARCHITECTURE.md` if there's no such file.
- **`decisions/<number>-<slug>.md`**: the choice of stack, with the reasons and the rejected alternatives in the plan's "Choices". Use `documentation/templates/decision-record.md` without its "Affects" line and its comments. The number comes from `scripts/next-number.sh decision`.

Write the plan's other decision records too. One about several parts goes in `documentation/decisions/` and keeps its "Affects" line. Save each record before asking for the next number.

`scripts/check-process.sh` fails when a guide names a file in backticks that doesn't exist. Only `check-fast.sh` and `check-all.sh` may be missing for now. Mention the part's other files in step 2, once they're there.

### Write a part's rule files

Copy the text, so that no rule gets lost, and then adapt it. `cp` overwrites, so first check that none of the files exist. For the part in `apps/shop`:

```bash
mkdir -p apps/shop/guidelines
cp <skill>/part-files/AGENTS.template.md apps/shop/AGENTS.md
cp <skill>/part-files/guidelines/CONVENTIONS.md apps/shop/guidelines/
cp <skill>/part-files/guidelines/COMPONENTS.md apps/shop/guidelines/   # only for a part with a display
```

A part has a display when people see an interface that it draws: a web page, a mobile or desktop app, or a library of components for one. A command line tool that prints text has none.

- **Keep every rule that the plan doesn't list as left out.** That the project is still small is never a reason to drop or postpone one. If a rule turns out to have nothing to apply to, add it to the plan's list with the reason, and tell the user.
- **Write the rules in the technology's own terms:** its words for props and callbacks, its file names, and its usual folders where they differ. An app that isn't built with web technology gets its platform's touch size, and its platform's way to share colors and sizes.
- **The main screen size** is the one in the plan. If the plan decided on another one than the narrow screen, change every rule that mentions it.
- **A folder or file that doesn't exist yet** is written without backticks, or in a code block. Use the same folder names in the rules and in the linter's configuration.
- **Do what each HTML comment says, then delete it.**

Then read the skill's three files again, rule by rule: each one is in the part's files, or in the plan's list. This must print nothing:

```bash
grep -rn -e '<!--' -e '<Part>' -e '<What this' -e '<How files' apps/shop/AGENTS.md apps/shop/guidelines
```

### Fill the gaps

Replace each `{{GAP}}`. `node <skill>/scripts/copy-files.mjs . --check-gaps` lists where they are:

| Gap | Fill it with |
|---|---|
| `PROJECT_NAME` | The project's name |
| `PROJECT_DESCRIPTION` | What it does and for whom, ending with a full stop. It continues a sentence after a colon |
| `PART_ROWS` | One row per part: ``\| `apps/shop/` \| <what it is> \| changing it: `apps/shop/AGENTS.md` \|`` |
| `COMMANDS` | The commands for the whole project, one per line with a comment, such as `npm ci`. Delete the line if there are none |
| `BUG_TASK_NUMBER` | `bugTaskNumber` from the settings file |
| `HOW_TO_TRY_THE_APP` | For each part: how to start it, where to see it, and how to stop it |
| `PART_JOBS` | One CI job per part, with an empty line between them: see below |
| `PART_JOB_NAMES` | The parts' names, separated by a comma and a space |
| `BASELINE_ROW` | Last, once the guides are final: see below |

**A part's CI job** has the part's name, indented by two spaces. It installs what the part needs, then has a step that is exactly `- run: <folder>/check-all.sh`.

- **TypeScript:** copy the job in `<skill>/typescript/ci-job.yml`, without its comment line. Fill in `PART_NAME` and `PART_FOLDER`.
- **Another stack:** start with the same checkout step. Use only GitHub's own actions (`actions/…`), at their latest major version: `gh api repos/actions/<name>/releases/latest --jq .tag_name`. When a tool's documentation suggests another publisher's action, install the tool with a command instead, as `<skill>/needs.md` says. Install the part's packages exactly as its lock file says.

**The baseline row** is `| <today> | baseline | <CLAUDE.md> | <AGENTS.md> | <MEMORY.md> | <total of the three> | <skill descriptions> |`, in words:

```bash
wc -w CLAUDE.md AGENTS.md
grep -h '^description:' .claude/skills/*/SKILL.md | wc -w
```

`MEMORY.md` is your memory index for this project, outside the repo. Count 0 if there's none.

### Check

```bash
node <skill>/scripts/copy-files.mjs . --check-gaps
scripts/check-process.sh
node scripts/decisions/decision-index.mjs --area <part>   # lists the part's record on its stack
```

## 2. Set up each part's tools

Done when: each part's `check-all.sh` passes, and so does `scripts/check-process.sh`.

### A TypeScript part with a preset

The presets are `react-vite`, `server` and `library`. Name every such part in one command, then run it again with `--check-gaps`:

```bash
node <skill>/scripts/copy-files.mjs . --typescript react-vite:apps/shop --typescript library:packages/prices
```

Fill `PACKAGE_NAME`, in the root and in each part, with the project's name in lowercase words joined by hyphens. If a root file was skipped because it exists, add what the skill's version in `<skill>/typescript/root/` has and it lacks.

In each part's `eslint.config.js`, `packagesNotInLogic` names the packages that display, store or send data, such as a database client. Add the ones that the part uses.

Then run `npm install`, which creates `package-lock.json`.

### A part without a preset

For TypeScript, first copy the shared files with `--typescript root` in the same way (once, together with the parts that have a preset), and make the part's configuration extend them. The part needs its own `package.json`, named like the preset's: `@<package name>/<part>`.

Then, for any stack, set up the tools in the plan's "Choices", following their current documentation, not memory:

- **Pinned versions:** a lock file, in git, and the language's version in the file its tools read. Correct a generated file that still allows an older version.
- **Tool configuration:** warnings fail, and type checks are strict and cover the tests. Formatters and linters leave Markdown out, because the process checks read it as text.
- **Checks of the rule files:** each one that the plan lists, in the linter's configuration. Its message says what to do instead.
- **One small source file with a test,** so that every check has something to check. Don't start on the app's features.
- **`check-fast.sh`:** formatting, linting and type checks. It only checks, and never changes a file. It runs them all even when one fails, then fails if any did. Without the installed packages, it says which command installs them.
- **`check-all.sh`:** `check-fast.sh`, then the tests, then the build if the plan has one. It stops at the first failure.

Use `<skill>/typescript/server/check-fast.sh` and `check-all.sh` as the model. Both scripts work from any folder and are executable (`chmod +x`). A need that the plan says doesn't apply gets no command.

### Check

- Run each part's `check-all.sh`, and once from another folder too. The tests must report how many ran. Many linters print nothing when they pass, so step 4 is what shows that each tool finds the part's files.
- Start each part that runs, call it as its users would (for a web part, open the page in a browser if you have one, or else request it with `curl`), and stop it. A visible name or title that the preset filled with the part's name becomes the project's.
- Add the real commands and files to the part's `AGENTS.md` and `ARCHITECTURE.md`, and correct the README and the guides where they differ. If the root `AGENTS.md` or `CLAUDE.md` changed, update the baseline row.
- In the part's rule files, a rule with an automatic check stays as one line that says it's checked.
- Run `scripts/check-process.sh`.

## 3. Turn on the hooks

Done when: git uses `.githooks/`.

Run `scripts/setup.sh`. If it refuses because of other hooks, tell the user what it found and ask. Don't turn them off yourself.

Check that `git config core.hooksPath` prints `.githooks`.

## 4. Show that each check and hook fails when it should

Done when: each introduced mistake was caught, then removed.

### Commit the setup

Look at `git status --short --untracked-files=all` first: the repo is public. If it lists a file of the user's that the plan doesn't mention, ask before committing it. Then stage everything and commit without `--no-verify`. Put this line in the message, on a line of its own, since the push hook looks for it:

```
Tasks: none — this sets up the project; its first tasks come in the next PR
```

### Make a temporary copy

A script makes the copy from the last commit, makes one mistake after another in it, and deletes it, so the copy needs no bullet in "To clean up". Nothing in it can reach GitHub. You don't need to read the script. Name every part that has a preset, as in step 2. Give the command 10 minutes, since it installs the packages and runs the checks many times:

```bash
node <skill>/scripts/try-mistakes.mjs . --typescript react-vite:apps/shop --typescript library:packages/prices
```

It first checks that everything passes without a mistake, or a failure would prove nothing. Then it tries:

- **The parts with a preset:** a mistake for each of the preset's tools, and for each of its checks of the rule files.
- **The process checks:** a mistake for each.
- **The commit hook:** a fake key, a guide that names a missing file, and a mistake in each part.
- **The push hook:** a push to `main`, a badly named branch, a branch without a task file, and a push that has to go through.

`--only <part>` runs only that part's commands, and can be repeated. The script then lists the parts that it left out, and doesn't say "Every mistake was caught". The reminders in `.claude/settings.json` aren't tried, since they block nothing.

### Choose the mistakes for other tools

The script doesn't know the mistakes for a part without a preset, or for a tool, check or package that you added to a preset, such as one in `packagesNotInLogic`. Choose one for each tool that the part's two commands run: formatting, each linter, types, a failing test, and the build if there is one. Add one for each check of the rule files that the plan lists, such as a file in the logic folder that imports display code. Each is a mistake that only that tool finds. Write them all in `project-setup-mistakes.json`, in the project's root, and never commit it. First add to "To clean up": "The file `project-setup-mistakes.json`". For example:

```json
{
  "install": ["uv sync --directory apps/api"],
  "mistakes": [
    { "part": "api", "what": "the linter", "file": "src/mistake.py", "text": "import os\n", "command": "check-fast.sh", "caughtBy": "F401" }
  ]
}
```

- **`install`**: the commands that install the parts' packages, run from the root of the copy. Leave out npm packages with a lock file, which the script installs itself.
- **`file`**: the path in the part's folder. **`text`**: the whole file. It replaces a file that exists.
- **`command`**: `check-fast.sh`, or `check-all.sh` for tests and the build. A mistake for `check-all.sh` must pass `check-fast.sh`, so format it well.
- **`caughtBy`**: text that this tool prints about this mistake, and that isn't printed without it. Name a file without its folder, since paths can look different in the copy.

Never use a real or fake key as a mistake: the script makes its own. Then give the file to the same command, with the options above for the parts that have a preset:

```bash
node <skill>/scripts/try-mistakes.mjs . --typescript react-vite:apps/shop --own-mistakes project-setup-mistakes.json
```

### Finish

The script says "Every mistake was caught" when nothing is left to do. Otherwise:

- **"NOT CAUGHT":** fix the check, the hook or your own mistake, not the script. Commit a fix in the project, and run the script again. Only a mistake against a rule that the plan leaves out needs no fix.
- **"Still to try":** choose those mistakes, as above.
- **"Skipped":** check that each reason fits the plan.
- **"What … runs that this script has no mistakes for":** compare these lines with the mistakes that you gave. Add one for each tool that has none, and run the script again, also if it says that every mistake was caught.
- **It stopped with an error:** nothing is shown yet. Fix the cause and run it again.

Then delete `project-setup-mistakes.json` and its bullet, if you wrote it. In the project, `git status --short` must print nothing. Tell the user in a sentence or two what was tried and what was skipped.

## 5. Push the setup to GitHub

Done when: CI passes on `main`.

First run `scripts/scan-for-secrets.sh --history`. What's pushed to a public repo can't be taken back.

**Create the repo,** if the plan says so and it doesn't exist yet (`gh repo view <owner>/<name>`):

```bash
gh repo create <owner>/<name> --public --source . --remote origin --description "<what the app does>"
```

If the name is taken by something else, ask the user for another.

**If the rules of step 6 are already on,** because this step is done again, `main` changes only through a branch and a PR that the user merges, whatever is said below.

**`main` has no commits on GitHub:** push to it directly. This push, and the push of a fix that this first CI run needs, are the only ones that skip the push hook. Commits never skip theirs.

```bash
git push --no-verify -u origin main
gh repo view --json defaultBranchRef --jq .defaultBranchRef.name   # must be main
```

If it isn't `main`, run `gh repo edit --default-branch main`.

**`main` already has commits:** push `chore/project-setup` normally, and open a PR with every section of `.github/pull_request_template.md` filled in. Once its checks pass, give the user the link and ask them to review and merge it. Then wait. Don't merge it or go on to step 6 before that. They can also come back later with `/project-setup`. Once `gh pr view <number> --json state --jq .state` says `MERGED`, update `main` and delete the branch here and on GitHub, which doesn't do it by itself before step 6. Follow the first two paragraphs of `<skill>/project-files/dot-claude/skills/finish-pr/SKILL.template.md` § 3, not the project's copy, which can be its own.

**Wait for CI on `main`,** with the commit that was pushed:

```bash
for attempt in 1 2 3 4 5 6 7 8 9 10; do
  run="$(gh run list --workflow pr-checks.yml --branch <branch> --commit <commit> --limit 1 --json status,conclusion,databaseId --jq '.[] | "\(.status) \(.conclusion) \(.databaseId)"')"
  case "$run" in completed*) break ;; esac
  sleep 10
done
echo "${run:-no run yet}"
```

Run it again until it says `completed`. The steps below wait the same way, with the PR's branch and latest commit. Don't judge by single checks before that: `all-checks-passed` appears only once the other jobs are done.

If it says `failure`, read `gh run view <databaseId> --log-failed`, fix the cause, and commit. Then push it the same way: to `main` if it had no commits before this setup, and otherwise through another PR that the user merges. Never weaken a check to make it pass.

## 6. Turn on the rules for `main`

Done when: GitHub lists them as active.

`gh` fills in `{owner}` and `{repo}` itself. Repo settings, for squash merges only and for deleting merged branches:

```bash
gh api --method PATCH 'repos/{owner}/{repo}' \
  -F allow_squash_merge=true -F allow_merge_commit=false -F allow_rebase_merge=false \
  -F delete_branch_on_merge=true --silent
```

Then look at what already protects `main`:

```bash
gh api 'repos/{owner}/{repo}/rules/branches/main' --jq '.[] | {type, ruleset_id}'
gh api 'repos/{owner}/{repo}/branches/main/protection'   # "Branch not protected" when there's none
```

- **Nothing:** create the ruleset below. Leave rulesets for other branches or tags alone.
- **A ruleset for `main`:** change it as described below, if it differs.
- **The older kind, "branch protection":** it applies together with the ruleset, so an approval or an old check that it requires would block every PR. Show the user what it requires, and ask whether to remove what conflicts. Don't go on to step 7 before that's settled.

```bash
gh api --method POST 'repos/{owner}/{repo}/rulesets' --input - <<'JSON'
{
  "name": "Protect main",
  "target": "branch",
  "enforcement": "active",
  "bypass_actors": [],
  "conditions": { "ref_name": { "include": ["~DEFAULT_BRANCH"], "exclude": [] } },
  "rules": [
    { "type": "deletion" },
    { "type": "non_fast_forward" },
    {
      "type": "pull_request",
      "parameters": {
        "required_approving_review_count": 0,
        "dismiss_stale_reviews_on_push": false,
        "require_code_owner_review": false,
        "require_last_push_approval": false,
        "required_review_thread_resolution": false,
        "require_extra_approval_for_unattributed_changes": false,
        "allowed_merge_methods": ["squash"]
      }
    },
    {
      "type": "required_status_checks",
      "parameters": {
        "strict_required_status_checks_policy": false,
        "required_status_checks": [{ "context": "all-checks-passed", "integration_id": 15368 }]
      }
    }
  ]
}
JSON
```

`15368` is GitHub Actions, so nothing else can report the check as passed. GitHub doesn't let authors approve their own PR, so requiring an approval would block every PR.

To change a ruleset that exists, send the complete body to `repos/{owner}/{repo}/rulesets/<id>` with `--method PUT`. Whatever the body leaves out can be lost, so start from what `gh api` prints for that id.

**Check** what GitHub applies to `main`, and that nobody can bypass it:

```bash
gh api 'repos/{owner}/{repo}/rules/branches/main' --jq '.[] | {type, parameters}'
gh api 'repos/{owner}/{repo}/rulesets/<id>' --jq '{enforcement, bypass_actors, current_user_can_bypass}'
gh api 'repos/{owner}/{repo}' --jq '{allow_squash_merge, allow_merge_commit, allow_rebase_merge, delete_branch_on_merge}'
```

It must list the four rules with the values above, `active`, no bypass actors, and `never`.

From now on, every change goes through a PR, and only step 7 skips the hooks.

## 7. Open the throwaway PR

Done when: GitHub blocked its merge, and the PR and its branch are gone.

Start with a clean working folder, on the branch whose checks are being shown: an up-to-date `main` for a new project. Add to "To clean up": "The branch `test/failing-checks`, here and on GitHub, and its PR".

1. Create the branch: `git switch -c test/failing-checks`.
2. Add one failing test to each part. Never use a secret as the mistake.
3. Commit and push past the hooks, which would stop these mistakes. Don't make it a draft, since GitHub reports a draft differently:

   ```bash
   git add --all
   git commit --no-verify -m "Fail on purpose in each part"
   git push --no-verify -u origin test/failing-checks
   gh pr create --base main --title "Don't merge: shows that failing checks block a merge" --body "Each part has a failing test on purpose. This PR will be closed."
   ```

4. Add the PR's number to the bullet. Then wait for CI as in step 5, and list the results:

   ```bash
   gh run view <databaseId> --json jobs --jq '.jobs[] | "\(.conclusion) \(.name)"'
   ```

   Every part's job and `all-checks-passed` must say `failure`, and `process-checks` and `secret-scan` must say `success`. Look at the log of each part's job: the failing test must be the reason.
5. Ask GitHub whether the PR can be merged: `gh pr view <number> --json mergeStateStatus --jq .mergeStateStatus`. It must say `BLOCKED`. `UNKNOWN` means that GitHub hasn't worked it out yet: ask again after a few seconds. `UNSTABLE` means that the failing check isn't required: fix the rules in step 6.

   **Never try to merge it, not even to see it refused.** If the rules were wrong, the mistakes would land on `main`.
6. Go back to the branch you started from (`git switch <branch>`), then close the PR and delete its branch:

   ```bash
   gh pr close <number> --delete-branch
   gh pr view <number> --json state --jq .state       # CLOSED
   git ls-remote --heads origin test/failing-checks   # prints nothing
   git branch --list test/failing-checks              # prints nothing
   ```

   With `--repo`, `gh` leaves the local branch behind. If the last command still prints it, delete it with `git branch -D test/failing-checks`: it held only mistakes.

Then remove the bullet.

## 8. Open the first real PR

Done when: the PR is open for the user to review, and the first task that `task-index.mjs` lists is a step of the MVP.

Start from an up-to-date `main`: `git switch -c docs/mvp-design`.

### Write the task files

Follow `tasks/README.md` § Rules and `documentation/templates/task-section.md`. Take each number from `scripts/next-number.sh section`, and save the file before asking for the next one.

- **The MVP becomes `p1` tasks in the plan's order,** each small enough for one PR. The first is usually the LLD of the first feature, in the category `tech`. It also settles the HLD's open questions and its "Decision records" line, and gets the user's approval of the HLD, with an item for each. A later feature that this LLD doesn't cover starts with extending it.
- **A task that needs another one** has a line `**Blocked by:** § N`, and right after it a line that says why.
- **The task that introduces server data,** if the plan puts its rules there: its first item is to add the section "Server data" to the part's `guidelines/COMPONENTS.md`. Write the adapted rules out in full as a list under that item, because the skill may not be installed when somebody starts the task.
- **What can wait is `p3`.** For a part that comes later, the task is to add it with `/project-setup add <the part>`. Don't use `p2` for it: a `p2` technical task would be listed before the MVP's first feature.
- **A large idea's task** keeps the known pieces and dependencies that the plan lists, and starts with writing its HLD.
- **A need that the plan lists as unmet** becomes a `p3` task too, since the plan may be deleted.
- **Task files that the project already has** got their format in step 1. Now make the other changes that the plan lists.

### Write the draft HLD

Copy `documentation/templates/hld.md` to `documentation/techDesign/mvp/hld.md`, and fill it from the plan. If the project already has a document that serves as its design, move it there as the plan says, and add what's missing.

- "Tracked in" lists the MVP's tasks, and each of those links to the HLD.
- "Status" stays `draft`. Only the user approves it.
- "Decision records" stays `open`, even if the setup already wrote some of them. The first task settles it.
- "Out of scope" lists what can wait, with each task's number, and every idea under the plan's "Left out" as not planned, with the reason: the plan may be deleted.
- What nobody decided yet goes in "Open questions". Don't decide it here.

### Check the order

```bash
node scripts/tasks/task-index.mjs
scripts/check-process.sh
```

The first task listed must be a step of the MVP. If it isn't, correct the priorities, categories or "Blocked by" lines.

### Open the PR

Commit, and push `docs/mvp-design` through the hooks. This PR needs no `/code-review`, although `guidelines/FINISHING_A_BRANCH.md` asks for one: it holds only what the plan already describes, and the user reviews it. Open the PR with `gh pr create`, filling every section of `.github/pull_request_template.md`. In "Tried in the running app", say "no", because it only holds documents and tasks.

Wait for CI as in step 5. It must say `success`. Then `mergeStateStatus` must say `CLEAN`, with `UNKNOWN` meaning to ask again. If it still says `BLOCKED` after a minute, the rules ask for something that the user can't give, such as an approval: fix step 6.

Leave the PR open. The user reviews and merges it.
