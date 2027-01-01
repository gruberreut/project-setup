# Plan what happens to existing files

Done when: the plan covers every case below that applies, or the repo's history was taken over. Then go back to the place in `<skill>/steps/6-plan.md` that sent you here, and go on from there.

The first sections are for the plan, under "Files" unless they say otherwise. Skip what doesn't apply. The last section is for after the approval.

## Files that are moved, replaced or combined

- **Moved:** say where to.
- **Replaced:** only an older version of a process script in `scripts/` can be.
- **Different from the GitHub repo's version:** say which version is used, or how the two are combined.

## Files with an agent's rules, other than `AGENTS.md` and `CLAUDE.md`

For a new part, leave them alone. In a new project:

- **Only one editor reads it,** such as `.cursorrules` or `.cursor/rules/`: say which of its rules move to `AGENTS.md`, which are dropped because they conflict with the process, and that the file is then deleted. If the user wants to keep it, it isn't deleted.
- **Something else reads it too,** such as `.github/copilot-instructions.md`, which GitHub itself uses: it stays.
- **For each one that stays:** say which of its rules are also added to `AGENTS.md`, and which conflict with the process, with the change you propose to each. If the user declines a change, the rule stays as it is.

## Files that are deleted

For each one, say whether its current content can be restored from git after the setup. It can if it's in a commit on GitHub's `main`, or in a local commit while GitHub's `main` has none. A local commit that was never pushed doesn't count otherwise, since the setup's PR is squashed and its branch deleted.

If it can't be restored, say that deleting it can't be undone, and offer to copy it first to a folder outside the project. The plan names that folder if the user wants the copy.

## Gaps from the fit check

List the gaps to fill, and the optional ones the user declined.

## Approved designs without a "Decision records" line

For each one, also in a new project, put the exact line in the plan, unless it's a gap that the user declined:

1. Read the whole design, and apply the test for designs in § Decision Records of `<skill>/project-files/AGENTS.template.md`. If you can't tell whether a decision reaches beyond its design, ask.
2. Look for existing records first (`git ls-files | grep decisions/`). List each missing record, with its decision and folder, under "Choices", and write `<new>` for its number in the line.
3. Next to the line, name the design's other decisions, which stay in the design, so that the user can check both groups.

Nothing else in the design changes, and it stays approved.

## The design check is added or replaced, or a design gets its line

Only for a new part, and also when no design is missing the line. A new project gets these files anyway. List `scripts/check-design-docs.mjs` and its test as added or replaced, and `documentation/templates/hld.md`, `documentation/templates/lld.md` and the root agent guide as extended. Without them, the next design would start without the line, and nothing would report it.

## After the approval: take over the repo's history

Only if GitHub has commits and the folder has none of its own:

```bash
git reset --quiet origin/main
git ls-files -z --deleted | xargs -0 -I{} git --literal-pathspecs restore -- {}
git branch --set-upstream-to=origin/main
```

The files in the folder stay as they are, and the ones that only the repo has are added. Never use `git reset --hard` or `git checkout` here: they overwrite the user's files. Then run `git --literal-pathspecs restore <file>` only for the files where the approved plan uses the repo's version.
