# Finishing a branch

What the agent does when the work on a branch is done, from the last task-file update to an open PR. The steps go in this order; refer to one by its name. Approvals follow `AGENTS.md` § Execution Approval Policy: a commit's approval also covers the push and the PR when `/code-review` has no meaningful findings. A finding is meaningful when it leads to a change on the branch, or when you disagree with it.

## Task files

Update the task files for the completed work, archiving finished ones, as a commit on the branch (`AGENTS.md` § Task Tracking). If there's really nothing to track, put a line `Tasks: none — <reason>` in a commit message; the push hook looks for one or the other.

## Feedback

Go through the user's messages since the branch started and list each piece of feedback on the work, as `.claude/skills/learn-from-feedback/SKILL.md` defines it. Run that skill now for any that hasn't been through it. Then show the user a table with one row each: the feedback, its principle, the existing rule or check you found (or "none"), and the guard or outcome. Say so if there was no feedback. Commit the guards and task items this step added before going on, once the user approves them.

## Decision records

Check that each decision the user confirmed for the branch has its record (`AGENTS.md` § Decision Records). If the branch made one that passes the test there but was never confirmed, tell the user and ask. Commit a missing record before going on, once the user approves it.

## Checks

Run `check-all.sh` for each part the branch changes, and `scripts/check-process.sh`. Fix what fails before going on.

## Review

Run `/code-review <level>` on the branch, choosing the level by what a missed problem could cost. Tell the user the level and why before running it. If the branch fits several, use the highest:

- `low`: nothing changes behaviour (task files, docs, wording).
- `medium`, the default: anything that runs or that agents follow (code, scripts, CI, hooks, `AGENTS.md`, guidelines, skills).
- `high`: a mistake would be costly or hard to notice (migrations, login and permissions, secrets, deleting data, the app's core logic).
- `xhigh`, `max` and `ultra`: only when the user asks.

If the review has meaningful findings, fix them in the working tree without committing, show the user the findings, the fixes and any you disagree with, and commit once they approve. Run it again on the new commit if that commit does more than fix the findings.

## Running app

If the branch changes what users see or do, try it in the running app. Otherwise, or if the app can't be run, the PR says "no" and why.

{{HOW_TO_TRY_THE_APP}}

- **Data:** use throwaway data, never the user's own.
- **Flows:** go through each changed flow, on each kind of device or screen size the app supports.
- **Problems:** handle one like a finding in the Review step. After any later change to what users see, go through the flows it affects again.
- **Afterwards:** tell the user what you checked, with screenshots where the layout changed. Stop what you started, and delete the throwaway data.

## Divergence

`git fetch origin`, then check divergence in both directions: `git log HEAD..origin/main` (remote commits the branch lacks) and `git log origin/main..HEAD` (exactly the commits the PR will carry). Stop and ask the user if the branch carries a commit they didn't approve for it, or if the new commits on `main` change the same files.

## Push

Check that `git status --short` is empty, so nothing the PR describes is left uncommitted. Push the branch: `git push -u origin <branch>`.

## PR

Open the PR with `gh pr create`, filling every section of `.github/pull_request_template.md`. "Why" gives the change's direct reason. "Summary" is 2–3 lines, and "Tried in the running app" gives the result of the Running app step. In "How AI was used", list only interactions that changed the PR, one short line each, with the user's corrections separate from slips the agent caught itself. Questions the user asked to understand the code aren't recorded, and prompts aren't quoted.

Then check the new PR against `.claude/skills/finish-pr/SKILL.md` § 2 and fix what's missing. The user reviews and merges it on GitHub; never merge it yourself. With the PR's link, tell them to type `/finish-pr` after the merge: it brings the folder back to an up-to-date `main` and deletes the branch.
