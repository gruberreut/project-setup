# Fit check

Done when: the user knows the result, and has answered about each gap. A project that doesn't fit is unchanged.

Decide whether a part can be added to this project now. Only read: don't edit, install, fetch or switch branches, don't run `scripts/setup.sh`, and don't fix what you find.

Go through "The repo and temporary problems" first. Then answer all the questions below it before you send the result, so that the user gets everything at once. Skip a check whose subject is missing: the task check without task files, the CI results without a workflow, and every command with `<repo>` without a GitHub repo.

**`unknown` is never a yes.** When a command fails, prints nothing useful, or you can't judge what it shows, say what you found and ask. `<repo>` is the `<owner>/<name>` that `look-at-folder.mjs` printed.

**Rare cases** are in `<skill>/steps/fit-check-rare-cases.md`. Read it only when a line below names one of its sections, then go on from that line.

## The repo and temporary problems

If `gitHub.isConnected` is `no`, follow "No GitHub repo" in the rare cases. Otherwise, look for temporary problems:

```bash
GIT_OPTIONAL_LOCKS=0 git status --porcelain                   # must print nothing
git rev-parse HEAD
GIT_TERMINAL_PROMPT=0 git ls-remote origin refs/heads/main    # must start with the same commit
```

If the remote isn't named `origin`, use its name.

- **There are uncommitted changes:** the user commits them or puts them aside.
- **The commits differ:** the folder is on another branch, is behind `main`, or has commits that weren't pushed. Say which. If it's on the branch of a merged PR and the project has `.claude/skills/finish-pr/`, `/finish-pr` fixes that.
- **GitHub can't be reached:** say what failed.
- **The PR that sets up the process or adds the first tasks is still open** (`gh pr list --repo <repo> --state open`): the user merges it first, then types `/finish-pr <number>` with that PR's number, if the project has that skill.

None of these is a result. Say what to fix, and to type `/project-setup` again afterwards. Then stop.

## Is the process there?

It doesn't fit if one of these is missing:

| Basic | How to check |
|---|---|
| A root agent guide | `ls -l AGENTS.md CLAUDE.md`. One of them is enough |
| Task files in the format of `<skill>/project-files/tasks/README.md` | `git ls-files tasks` lists files such as `tasks/tech/p1-4-tech-search.md` |
| A GitHub Actions workflow that runs checks on PRs | Read every file that `git ls-files .github/workflows` lists |

## Does it work today?

It doesn't fit if one of these fails for a reason other than a gap.

**A process check or CI run that fails only because of a missing piece listed under "Gaps" is that gap,** not a failure. Go through every problem that the output reports, and name the missing piece behind each one: a deleted hook, for example, also makes the guides name a file that doesn't exist. If a single problem has another cause, or you can't tell, the project doesn't fit. A check that can't run at all because of a gap, such as without the settings file, has shown nothing yet: say so, and that it runs in the first step after the gaps are filled.

1. **The project's own process checks:** `scripts/check-process.sh`. An older project may not have it. Then run the scripts that its workflow or agent guide names for checking tasks, decision records and docs. Read a script before running it, and leave it out if it changes files.
2. **The skill's current task check,** which also finds an older format, such as many finished tasks in one archive file:

   ```bash
   node "<skill>/scripts/check-task-files.mjs" . <bug number>
   ```

   The bug number is `bugTaskNumber` in `scripts/process-settings.json`. If that file doesn't exist, follow "No settings file" in the rare cases. If the check fails, name the files to convert first.
3. **The latest finished CI run on `main`:**

   ```bash
   gh run list --repo <repo> --workflow <workflow file> --branch main --event push --status completed --limit 10 --json databaseId,conclusion,createdAt,headSha,url
   ```

   Take the newest one that wasn't `cancelled` or `skipped`. Anything but `success` is a failure. `gh run view <databaseId> --repo <repo> --log-failed` shows what caused it. If the workflow doesn't run on pushes to `main`, follow "CI doesn't run on `main`" in the rare cases.

   If there's no finished run at all, the result is unknown.

**Don't run the parts' own checks or tests.** They may need installs or a database. CI's result is used instead.

## Can a part be added safely?

It doesn't fit if one of these is true:

- **Another tool manages the git hooks,** or git uses a hooks folder other than `.githooks`:

  ```bash
  # The hooks folder, or without one, the hooks that git already runs
  git config --show-origin --get-all core.hooksPath || find "$(git rev-parse --git-path hooks)" -maxdepth 1 ! -type d ! -name '*.sample' -perm -u+x
  git ls-files | grep -iE '(^|/)(\.husky/|\.?lefthook(-local)?\.|\.pre-commit-config\.ya?ml$|\.overcommit\.yml$|\.?simple-git-hooks\.|captainhook\.json$)'
  git grep -nE 'husky|lefthook|simple-git-hooks|pre-commit|hooksPath' -- ':(glob)**/package.json'
  ```

  If any of these shows a hook tool, a hooks folder other than `.githooks` or a hook, follow "Another hook tool" in the rare cases.
- **PR checks are split across workflows, or run outside GitHub Actions.** A final job can wait only for jobs in its own workflow. Count the workflows that check PRs: one that only adds labels, for example, isn't a check. Then see what reported on the last merged PR, or on the latest commit of `main` if no PR was merged yet:

  ```bash
  gh pr list --repo <repo> --state merged --base main --limit 100 --json number,url,mergedAt,headRefOid --jq 'max_by(.mergedAt)'
  gh api "repos/<repo>/commits/<headRefOid>/check-runs" --jq '.check_runs[] | [.app.slug, .name, .conclusion] | @tsv'
  gh api "repos/<repo>/commits/<headRefOid>/status" --jq '.statuses[] | [.context, .state] | @tsv'
  ```

  An app other than `github-actions`, or anything in the second list, runs outside. If it isn't clearly a check, such as a preview link, ask.
- **Another task system is in use.** A script can't judge this, so ask about anything these show:

  ```bash
  git ls-files | grep -v '^tasks/' | grep -iE '(^|/)(todo|backlog|roadmap)(\.[a-z]+$|/)|(^|/)\.(beads|taskmaster)/'
  git grep -nIiE 'jira|linear\.app|trello|asana|clickup' -- '*.md'
  gh issue list --repo <repo> --state open --limit 20 --json number,title
  ```

## Gaps

Look for these only if nothing above rules the project out.

```bash
node "<skill>/scripts/copy-files.mjs" . --compare
```

This lists the skill's files that are missing or different. A file that only differs isn't a gap: the project adapted it, or has another version of it.

**Required for a new part:**

| Needed | It's a gap when |
|---|---|
| The settings file, with the scripts that read it | `scripts/process-settings.json` or one of the skill's files in `scripts/` is missing. Process scripts from before the settings file are replaced: list each one, and leave the project's other scripts alone. If `.nvmrc` is missing or names a Node that the scripts refuse, that's a gap too: they need 24.2 or later, or 22.18 or later on the 22 line |
| The git hooks | `git ls-files -s .githooks` doesn't list `pre-commit` and `pre-push`, both with mode `100755`. Hooks that only aren't turned on in this clone aren't a gap |
| The secret scan | `pre-commit` doesn't run `scripts/scan-for-secrets.sh --staged`, or the workflow has no job `secret-scan` that runs it with `--history` |
| The final CI job | The workflow has no job `all-checks-passed` that waits for all the others, has a `paths` or `branches` filter that leaves out some PRs to `main`, or has a job that's skipped on PRs, such as a deployment. The required check would then never pass |
| Rules on `main` | They don't require a PR, require any check but exactly `all-checks-passed`, or require an approval, which nobody can give on their own PR: see below |
| Each existing part's two commands | `git ls-files -s <folder>/check-fast.sh <folder>/check-all.sh` doesn't list both with mode `100755` |
| Each existing part's CI job | The workflow has no job with the part's name that runs its `check-all.sh` |

The existing parts are the ones in the settings file. If it doesn't exist, "No settings file" in the rare cases says how to find them.

```bash
node "<skill>/scripts/check-main-rules.mjs" --repo <repo>
```

This only looks. What it lists under "To change" and "For the user to decide" is the gap, except a rule that clearly can't block the part's PR. Who can bypass the rules isn't a gap. If it says that GitHub shows only an admin what the older kind requires, that part is unknown, even if the rest is right: ask the user to find out from an admin. If it can't find out, the rules are unknown.

**Optional,** unless `scripts/check-doc-paths.mjs` reports the missing file because a guide names it, or would once the gaps above are filled. Then it's a required gap, since the checks fail without it:

- The process decision records that `--compare` lists as missing.
- An existing part without its own `AGENTS.md` or `CLAUDE.md`, or without an `ARCHITECTURE.md`.

An existing part without `guidelines/COMPONENTS.md`, or without some of the rules in `<skill>/part-files/`, isn't a gap.

**Approved designs without the "Decision records" line.** An older `check-design-docs.mjs` passes without it, so look for them yourself, if there's a folder `documentation/techDesign`:

```bash
grep -rnE '^(Status|Decision records):' documentation/techDesign
```

An approved design has this gap unless its line 7 is `Decision records:` with four-digit numbers separated by commas, or with `none — <reason>`. A missing line, `open`, another form or another place is the gap. A draft never has it.

- **Required** if a required gap above adds or replaces `scripts/check-design-docs.mjs`, or if the project's own check already reports the missing line: the checks fail without it.
- **Optional** otherwise. If the user declines it, the project's check and designs stay as they are.

Name the designs, and say what filling the gap changes: each gets a line that names the decision records later features have to follow, or says why there are none. The plan proposes each line, and the user confirms it there. The current check with its test, the line in both design templates and the agent guide's rules about it come along, so that the next design has it too. If the check is added or replaced and no design is listed, those still come along.

## The result

Send one message with one of these results, in plain words:

- **Doesn't fit:** everything that rules it out, what you saw, and what to do about each. If the basics are missing, say plainly that the skill can't bring the process into an application that already exists: it sets up new projects, or adds a part where the process is in place. If gaps also make the checks fail, say that these don't rule it out, that the skill can fill them later, and that CI can't pass until then, not even on the PR with the user's fix. Say that nothing was changed. Then stop, and don't offer to work around it.
- **Fits, with gaps:** the required ones and the optional ones, each with what it's for and what filling it changes, including in existing parts and on GitHub.
- **Fits:** say so in a line.

If `gitHub.userIsAdmin` isn't `yes`, follow "The user isn't an admin" in the rare cases before you go on, even if the project fits.

If something is unknown and nothing rules the project out, show the result so far and ask about it first. Ask one question per message:

1. Whether the plan should fill the required gaps. They go together: if the user declines one, explain what wouldn't work without it, and stop.
2. Each kind of optional gap, one at a time. A declined one is left as it is.

The answers go in the plan, and nothing is filled before it's approved. Go on with `<skill>/steps/4-interview.md`, whose questions are only about the new part.
