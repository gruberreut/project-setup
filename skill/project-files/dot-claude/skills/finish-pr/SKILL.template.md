---
name: finish-pr
description: Clean up after a merged PR (back to a clean, up-to-date main, branch deleted), or audit an open PR for merge readiness, without ever merging. On main without a PR number, bring main up to date. Use when the user types /finish-pr or asks to check, wrap up or clean up after a branch or PR.
argument-hint: "[pr-number]"
---

# Finish a PR

Arguments: `$ARGUMENTS` (optional PR number).

This skill checks an open PR, or cleans up after a merged one. **Never merge a PR**, and never push to `main`. The steps before a PR exists are the agent's own, in `guidelines/FINISHING_A_BRANCH.md`.

## 1. Find the PR

- If a PR number was given: `gh pr view <number> --json number,state,title,body,headRefName,url`
- On another branch than `main`: `gh pr view --json number,state,title,body,headRefName,url` (the PR for the current branch)
- On `main` without a number, there's no PR to look up: the user may have merged one on GitHub. Run `git pull --ff-only`, then follow "MERGED — clean up" below from "Finish by running" on, and stop. If `git branch` lists other branches, name them in the report, and say that `/finish-pr <number>` cleans up one whose PR was merged.

If a number was given and no PR is found, say so and stop. If none was given and the current branch has no PR, say so and stop. Otherwise branch on `state`.

## 2. OPEN — audit for merge readiness

Run `git fetch origin` first. If the PR's `headRefName` isn't the current branch, compare against `origin/<headRefName>` instead of `HEAD` below, and say so.

**a. PR template.** Read `.github/pull_request_template.md`. For every `##` section in it, check the PR body has the same heading with real content under it. A section counts as a gap if it is missing, empty, or holds only the template's own text: its `<!-- ... -->` comment (strip HTML comments before judging) or the unanswered "Tried in the running app" line. "How I verified it" needs content besides that line. List the gaps. If there are any, offer to fill them: draft the content from the commits and diff, show the user the **complete new body**, and run `gh pr edit <number> --body-file <file>` only after they approve it. Write the file to the scratchpad directory.

**a1. Summary and running app.** "Summary" is 2–3 lines covering what changed, how it was verified and known gaps. "How I verified it" has the "Tried in the running app" line, answered "yes" with the flows and devices checked, or "no" with a reason. For a PR that changes what users see or do, a "no" must say why the app couldn't be tried, and a "yes" must cover the commits made since the check that change it. Never draft a "yes" from the diff: when the line is missing, unanswered or out of date, do `guidelines/FINISHING_A_BRANCH.md` § Running app now, or answer "no" with the reason. List what's missing with the gaps from a.

**a2. Feedback outcomes.** In "How AI was used", every correction and every slip ends with what it led to (`→ check:`, `→ guide:`, `→ rule:`, `→ task § N` or `→ one-off`; `.claude/skills/learn-from-feedback/SKILL.md`). A `→ guide:` whose file is only the thing that was corrected is a gap too: the skill says when that tag applies. Feedback given after the PR was opened goes through `guidelines/FINISHING_A_BRANCH.md` § Feedback as well. List the lines without a valid outcome, and offer to add them the same way as in a.

**b. Commits vs description.** Run `git log origin/main..HEAD` (and `git diff --stat origin/main...HEAD`). Check the commits and changed files match what "What changed" describes: flag commits or files the description doesn't account for, and described changes with no matching commit. Also note if `git log HEAD..origin/main` is non-empty (the branch is behind main).

**c. Task-file rule** (see `AGENTS.md` § Task Tracking). The push hook, `.githooks/pre-push`, can't tell whether the change or the reason fits the work, so judge that here. Met if either:
- the PR changes a task file (`git diff -M --name-status origin/main...HEAD -- tasks/`) in a way that reflects its work; an unedited move into `tasks/done/` (`R100`) isn't enough on its own, or
- a commit message has a `Tasks: none — <reason>` line, and the reason is accurate (the change really has nothing to track).

**d. Report.** End with either **Ready to merge** (and the PR URL) or a short list of what's missing. Merging is the user's step on GitHub.

## 3. MERGED — clean up

For the PR's `headRefName`: `git checkout main`, `git pull --ff-only`, then delete the branch locally and on the remote. Before deleting, check that the local branch's tip is the PR's last commit (`git rev-parse <headRefName>` equals `gh pr view <number> --json headRefOid --jq .headRefOid`); if it isn't, stop and ask. If it is, delete with `git branch -D`: after a squash merge, git doesn't see the branch as merged, and `-d` can refuse. If the remote branch is already gone, say so and continue.

Finish by running `git status -sb` and confirm it shows `## main...origin/main` with no ahead/behind count and no changes. Report anything else as not clean.

Then run `node .claude/skills/harness-review/is-review-due.mjs`, which says whether a harness review is due:

- **It prints a line:** end the report with that line.
- **It prints nothing:** no review is due. Don't mention the harness review at all: no count, no "not due yet", no forecast.
- **It fails because the last review's PR isn't on `origin/main`:** look at that PR with `gh pr view <N> --json state --jq .state`. If it's `OPEN`, the review is still in progress: don't mention it. Otherwise, say in the report that the row in `.claude/skills/harness-review/context-size.md` can't be used, and why.
- **It fails for another reason:** give the reason in the report, instead of treating the review as not due.

## 4. CLOSED (not merged)

Report that the PR was closed without merging, with its URL, and stop. Don't delete the branch.
