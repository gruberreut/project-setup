# Continue an interrupted setup

Done when: "To clean up" says "Nothing", every ticked step was checked again, and the user agreed to go on from the first unticked step.

Work from `project-setup-plan.md`. Its answers are settled, so never repeat the interview's questions.

## 1. Offer to continue

If step 3 of the skill already said this and the user agreed, don't ask again. Otherwise, in a short message, say which project this is, which steps are done, what's left, and what's listed under "To clean up". Ask whether to continue. If the user says no, change nothing and stop.

If they want something different from the plan, change the plan, show what changed, and ask for approval before anything else. Untick the steps that the change affects.

## 2. Clear "To clean up"

Do this first, since what's left there can make a check fail. Take one bullet at a time, and remove it once you've checked that the thing is gone. It may already be, or may never have been made.

- **A temporary folder:** delete exactly the folder that the bullet names, once you've seen that it's outside the project and holds only what the setup puts there: `github.git` and `project`, or a clone of the project's repo in `repo`.
- **A throwaway PR:** if you're on its branch, switch back to the branch it started from. It held only mistakes, so discard what's uncommitted there. Close the PR with `gh pr close <number> --delete-branch`, and check that the local branch is gone too. Without a PR, delete the branch here and on GitHub. Step 7 then opens a new one, even if the checks of the closed one had already failed as they should.
- **Anything else:** undo exactly what the bullet says.

If you find something temporary that isn't listed, or changes that you can't explain, show them to the user and ask. They may be the user's own.

## 3. Check the ticked steps

First go through "Prepare git and save it" in `<skill>/steps/6-plan.md`, without saving the plan again. The setup may have stopped there, such as when GitHub couldn't be reached. Skip its commands about the repo's history if any step is ticked.

The interrupted step can have left another branch and half-written files, which the checks would report. Look at them first with `git status` and `git log --oneline -5`. A failure that comes only from those files belongs to that step, and doesn't untick an earlier one.

The steps are described in `<skill>/steps/7-set-up-project.md` for a new project, and in `<skill>/steps/7-add-part.md` for a new part. The plan's "Path" line says which. Check the "Done when" line of every ticked step:

| What the step promised | How to check it now |
|---|---|
| No gap is left | `node <skill>/scripts/copy-files.mjs . --check-gaps`, and again with the project's `--typescript` options if it has them |
| The checks pass | Install the packages, then run `scripts/check-process.sh` and each part's `check-all.sh` |
| The hooks are on | `git config core.hooksPath` prints `.githooks` |
| Each mistake was caught, then removed | No mistake is left in the project. If a check, a hook or a tool's configuration changed since the setup's last commit in that step (`git log` and `git status` show it), or you can't tell, do the step again |
| CI passes on `main` | The latest run on `main`: `gh run list --workflow pr-checks.yml --branch main --limit 1`. If it fails now, the fix goes through a PR once the rules are on |
| The rules are active | The checks at the end of that step |
| GitHub blocked the throwaway PR | The PR is closed, and its branch is gone here and on GitHub |
| A PR is open | `gh pr view <branch> --json state,url`. If the user already merged it, that's fine too |

If one no longer holds, untick that step, tell the user what changed, and do it again. Then check the ticked steps after it.

## 4. Go on

Switch to the branch that the next step works on. That step may be half done: look at what's already there and complete it. Copying the files again is safe, since it skips the ones that exist.

If the setup was waiting for the user to merge a PR, check whether it's merged. If it isn't, give them the link again.

Then read the section of the first unticked step, and go on from there.
