# Carry out the plan for a new part

Done when: every step in the saved plan is ticked.

Read `<skill>/steps/7-set-up-project.md` too. The rules at its top apply here, and the steps below name its sections instead of repeating them. Where the two differ, this file is right.

- **Everything goes on one branch and into one PR.** Nothing is pushed to `main`, and no commit or push of the part's branch skips the hooks.
- **An existing part changes only to fill a gap that the approved plan lists.** If the new part needs anything else from it, such as a new endpoint, that's a task.
- **The project's own rules, names and tools win** over the skill's defaults.
- **Name the plan's repo in every `gh` command,** with `--repo <repo>`, or instead of `{owner}/{repo}` in a path. In a clone with several remotes, `gh` can pick another one.

## 1. Start the branch and fill the gaps

Done when: git uses `.githooks/`, no file gap in the plan is left, and `scripts/check-process.sh` passes.

Check that `git status --short` prints nothing. Then start from the latest `main`:

```bash
git switch main
git pull --ff-only
git switch -c feat/add-<part>
```

**If the plan lists no gaps in files,** run `scripts/setup.sh` and `scripts/check-process.sh`, and go to step 2.

**Otherwise,** fill them in this order. Rules on `main` wait until step 6.

1. If the project's workflow has another name, `git mv` it to `.github/workflows/pr-checks.yml`, where the scripts look for it. Do this before copying, or the project gets a second one.
2. Follow "Copy the process files", with `--replace` only for the scripts that the plan marks as replaced. It works only in `scripts/`. The command copies everything that's missing, so afterwards delete what it lists under "Copied" that the plan doesn't include, such as decision records the user declined. Delete nothing that was there before. A copied decision record gets a new number: where a document names the missing one's old path, write the new path.
3. **Extend the existing guides,** which the command skipped. Read each one in full, compare it with the skill's version, and add only what the plan's gaps need. Where the two disagree, keep the project's rule, or ask if the process can't work with it. If the plan adds or replaces `scripts/check-design-docs.mjs`, the root guide gets the rules about designs from the skill's § Decision Records, instead of any that contradict them, and both design templates get the "Decision records" line with its explanation. A `CLAUDE.md` that's a real file keeps everything and gets only what's missing. One that's a link to `AGENTS.md` stays a link.
4. Follow "Write the project's own files" for what's missing, with only the existing parts in the settings file and the project's own bug number. Fill the copied files' gaps as in "Fill the gaps".
5. **Give each approved design in the plan its "Decision records" line,** as line 7, with an empty line before and after it. First write the records that the plan lists for it, as in "Create a part", dated when the decision was made if git or the design shows it, and put their numbers in the line. Link to them where the design describes the decision. Change nothing else in the design.
6. **Extend what else exists,** which the command skipped too: a hook in `.githooks/` gets the checks it lacks from the skill's version, and is made executable (`chmod +x`). `.nvmrc` gets the version in the plan.
7. **Extend the workflow:** the missing jobs come from `<skill>/project-files/dot-github/workflows/pr-checks.yml`. Each existing part without a job gets one, as in "A part's CI job". Every job goes in the `needs` of `all-checks-passed`. The workflow must start on every PR and none of these jobs may be skipped there, or the required check never passes: change filters and conditions as the plan says. If the workflow doesn't run on pushes to `main`, add that trigger.
8. **Give an existing part what it lacks:** `check-fast.sh` and `check-all.sh` call the tools that the part already has. Don't add tools or change its code. Its guide and architecture page describe the part as it is. Don't copy the rule files from `<skill>/part-files/` into it: its code may not follow them. Install its packages and run its `check-all.sh`: if it fails, show the user and ask.

Then run `scripts/setup.sh`, `scripts/check-process.sh` and `node --test "scripts/**/*.test.mjs"`. If `setup.sh` refuses because of other hooks, don't turn them off: tell the user and ask. Commit the filled gaps separately from the part, ending the message with `Tasks: none — <reason>`.

## 2. Create the part

Done when: the part's `check-all.sh` passes, and `scripts/check-process.sh` reports nothing, except that the part has no CI job until step 3 adds it.

1. Add the part to `scripts/process-settings.json`, and follow "Create a part" for its folder. Add what its tools generate and install to the root `.gitignore`, or the other parts' tools may check those files too.
2. Follow "Set up each part's tools" for this part only. If the project already has parts on the same stack, use their shared configuration and versions instead of adding a second set. If the part needs a newer Node than `.nvmrc` names, as the TypeScript preset can (`engines` in its root `package.json`), the plan says whether to raise it. Then run the other parts' `check-all.sh` with that version. The preset skips a root file that exists: add only what the new part needs, such as its folder in `workspaces`. Leave `eslint.config.base.js` as it is, also when it's from an earlier version of the preset. The checks of the rule files are in `eslint.rule-files.js`, which the command adds, and they hold only for a part whose own `eslint.config.js` uses them. Don't add them to an existing part's. If the project shares its ESLint configuration in another way, the new part's extends that instead of calling `createBaseConfig`, and keeps the rest.
3. If a file changed that other parts use, such as the root `package.json` or lock file, install the packages and run those parts' `check-all.sh` too.
4. Add the part to the root guide's table, to its commands if it lists each part's, to `README.md`, and to "Running app" in `guidelines/FINISHING_A_BRANCH.md`, if the project has them.
5. Describe how the part connects to the others in its own `ARCHITECTURE.md`. What several parts now share goes in `documentation/ARCHITECTURE.md`. If a shared document is no longer true, such as a design doc that says there's only one part, correct that sentence. Leave the other parts' pages alone: if one is no longer true, add the correction to a task.
6. Leave the baseline row in `context-size.md` as it is. It holds the size at the project's setup.
7. **The part's first feature and what can wait become tasks,** as the plan lists them. Follow the project's `tasks/README.md`, and the first list under "Write the task files". Ideas under the plan's "Left out" go in the task of the part's first feature, as not planned, with the reason: the plan may be deleted.

Don't commit yet: the commit hook blocks a part without a CI job.

## 3. Add its CI job

Done when: `scripts/check-process.sh` passes, and the part is committed.

Add the job to `.github/workflows/pr-checks.yml` as in "A part's CI job", and the part's name to the `needs` of `all-checks-passed`. Change no other job.

Look at `git status --short --untracked-files=all` before staging, since the repo is public. Commit without `--no-verify`. If the commit changes no task file, end its message with `Tasks: none — <reason>`.

## 4. Show that each check and hook fails when it should

Done when: each introduced mistake was caught, then removed.

Follow the section with the same title, from "Make a temporary copy" on. The part is already committed on its branch, and the copy is made from that commit. Name the new part with `--only`, and each existing part whose commands or CI job step 1 added. Name those made from a preset with `--typescript` too:

```bash
node <skill>/scripts/try-mistakes.mjs . --only orders --typescript server:apps/orders
```

- **Parts without a preset** need your own mistakes: see "Choose the mistakes for other tools".
- **If a part needs a service or a file that git ignores,** such as a database or `.env`, ask the user how to provide it, and put the command for it in `install`. A service that it starts in the background with `&` is stopped at the end, but a container isn't: stop that yourself. Never copy real credentials.
- **The script always tries the process checks and the hooks,** and that a CI job missing from `needs` is reported. What it says about a project's own hook or check that step 1 didn't change may need no fix.

It's done when the script says "Every mistake that was tried was caught", and the parts it lists as left out are the ones that step 1 didn't change. If no part is left out, it says "Every mistake was caught".

## 5. Open the PR

Done when: the PR is open, and all its checks pass.

Follow the project's `guidelines/FINISHING_A_BRANCH.md`, or its own way of opening a PR. Push without `--no-verify`. The PR says which gaps it fills, and which files of existing parts changed for that. If the review leads to a change that the plan doesn't cover, ask first.

Wait for CI as in "Push the setup to GitHub", with the part's branch and its latest commit. It must say `success`, and `gh run view <databaseId> --json jobs --jq '.jobs[].name'` must list the new part's job and `all-checks-passed`. Never weaken a check to make it pass.

Leave the PR open. The user reviews and merges it.

## 6. Check the rules for `main`

Done when: GitHub lists active rules for `main` that require a PR and exactly the check `all-checks-passed`.

Look at both kinds of rules:

```bash
gh api 'repos/<repo>/rules/branches/main' --jq '.[] | {type, ruleset_id, ruleset_source_type, parameters}'
gh api 'repos/<repo>/rulesets/<ruleset_id>' --jq '{enforcement, bypass_actors, current_user_can_bypass}'
gh api 'repos/<repo>/branches/main/protection'   # "Branch not protected" when there's none
```

They're right only if nothing else can block a merge either, such as a required approval, which nobody can give on their own PR. Who can bypass the rules is the user's choice: if somebody can (`enforce_admins` for the older kind), tell the user and ask.

A user who isn't an admin gets "Not Found" from the last command, and `null` for `bypass_actors`. Look at the older kind as in "The older kind of rule on `main`" in `<skill>/steps/fit-check-rare-cases.md`. If there is one, use what an admin told the user about it, and ask if that's missing. Tell the user that GitHub doesn't show them who can bypass the rules.

If they're right, this step is done. Otherwise, **never change them before the PR is open,** and first ask the user, in one message:

- what will be created or changed, with the old and the new list of required checks, and any required approval that would block the user's own PRs
- if the plan has no step 7: that the change adds it, a throwaway PR that fails on purpose and is then closed, to show that the new rules block a merge
- that every other open PR can't be merged until this one is merged and that PR is updated from `main`. Name them: `gh pr list --state open`

The plan's approval isn't enough for this. If the user says no, change nothing, leave this step unticked, and stop: without the rules, the new checks can't block a merge.

After a clear yes, write the old rules in the plan's "GitHub" section, so they can be restored. If the plan has no step 7, add it to the plan's "Steps", with its title and "Done when" line from below. Then:

- **No rules:** create the ruleset in "Turn on the rules for `main`". Leave the repo's other settings as they are, unless the plan changes them.
- **A ruleset that requires other checks:** change it as that section says. Replace only its list of required checks, add a missing rule from that section, and keep everything else.
- **The older kind, "branch protection":** change only its required checks:

  ```bash
  gh api --method PATCH 'repos/<repo>/branches/main/protection/required_status_checks' --input - <<'JSON'
  { "checks": [{ "context": "all-checks-passed", "app_id": 15368 }] }
  JSON
  ```

  If it has no required checks to change, or doesn't require a PR, create the ruleset too: both kinds apply together.
- **A ruleset whose `ruleset_source_type` isn't `Repository`:** it belongs to the organization, so ask the user to change it.

Look at the rules again afterwards.

## 7. Open the throwaway PR

Done when: GitHub blocked its merge, and the PR and its branch are gone.

**Only if the plan has this step,** because the rules on `main` change. Otherwise, go on with step 8 of the skill.

Follow the section with the same title, with these differences:

- **Start from the part's branch,** not from `main`, so that the new CI job is tested too. Everything on it must be pushed.
- **Make a mistake in the new part,** and in each existing part whose commands or CI job step 1 added. Only those parts' jobs and `all-checks-passed` must fail. The PR's text names them.
- **Go back to the part's branch** afterwards, and check that the part's PR is still open, passes, and has no commit from the throwaway branch.
