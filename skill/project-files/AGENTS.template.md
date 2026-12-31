# AGENTS.md

Rules for any AI coding agent working on {{PROJECT_NAME}}: {{PROJECT_DESCRIPTION}} The reasons behind the rules are in decision records (§ Decision Records).

## Where things live

| Path | Holds | Read before |
|---|---|---|
{{PART_ROWS}}
| `tasks/` | Task sections and bugs, one file each | creating, numbering, referencing or archiving one: `tasks/README.md` |
| `documentation/` | Design docs in `techDesign/<topic>/`, `templates/`, and `ARCHITECTURE.md` once several parts share something | changing a design or a rule |
| `decisions/`, in each part and in `documentation/` | Decision records: why something was chosen, and what was rejected | changing a design or a rule: § Decision Records |
| `guidelines/` | Conventions shared by several parts; one part's are in its own `guidelines/` | naming: `guidelines/NAMING.md` |
| `scripts/process-settings.json` | The project's parts, for the scripts that check tasks and docs | adding, renaming or moving a part, which also needs its job in `.github/workflows/pr-checks.yml` |

Each part of the application has its own agent guide, guidelines, architecture page and decisions in its folder. Only what several parts share goes in the root folders.

## Execution Approval Policy

- Make no code changes or implementation steps until the user explicitly approves execution; until then, plan and discuss. Exception: a cheap automatic check added under `.claude/skills/learn-from-feedback/SKILL.md`.
- If approval is ambiguous, ask for a clear "approve execution".
- Commit needs approval, which also covers the push and the PR when `/code-review` has no meaningful findings. Otherwise, show the findings and the fixes, and ask again. Never merge a PR.

## Working with the user

- Ask one open question per message, and wait for the answer before asking the next.
- Describe a task section in words, with its number only in parentheses.
- When the user wants a new part, such as a mobile app, an API or a service, and the project-setup skill is installed (`~/.claude/skills/project-setup`), suggest typing `/project-setup add <the part>` before planning to add it by hand. A feature of an existing part is a normal task.
- When planning, check the real state of the repo and point out what's missing, not only what was asked.
- Run slow checks that don't depend on each other at the same time, and never skip one.

## Names in code

A name says what it means to someone who reads only the place it's used. Check each name you add or change before showing the work. Examples: `guidelines/NAMING.md`.

- A function or constant is named for what it does; a result or status for what happened, from the caller's side; a boolean for the condition it checks.
- A word that fits anything (`data`, `info`, `handle`, `process`, `ready`, `state`) gets a qualifier.
- An entity has one name in every part and layer. Renaming one is a single pass across all of them. Text users see may differ.
- Prefer a clear name, type or extracted function to a comment. Comments say what code can't, such as why.

## Tests don't drive production code

Production code defines correct behaviour; tests verify it. When a test fails, fix the test, fixture or setup; don't weaken production code to pass it. If it can't pass without a product change, stop and explain the conflict, citing the files.

## Task Tracking

- **Choosing work:** run `node scripts/tasks/task-index.mjs`. Take what is under "due now", else the first unblocked section, unless the user picks another, and read only that file. Before a feature, do the open p1 and p2 `bug` and `tech` sections in the same area (`--all`), or ask the user.
- **Task files:** follow `tasks/README.md` § Rules to create, number, reference or archive one.
- **Templates:** a new design doc, architecture page or task section starts as a copy of its template in `documentation/templates/`.
- **Every PR leaves the repo consistent, or the gap tracked.** In the same PR, tick finished items, reword items the change made out of date, and add work it uncovered. An inconsistency may stay only when a task item records closing it.
- **Design docs** live in `documentation/techDesign/<topic>/` as `hld.md` and `lld.md`. A new design doc and its task section link to each other. A task attached to an HLD starts with writing its LLD and getting it approved; implementation waits for that approval.

## Branch Workflow

- Branch from an up-to-date `main` (`git fetch origin`; local `main` matches `origin/main`), named `<type>/<short-description>`, where the type is `feat`, `fix`, `chore`, `docs`, `refactor`, `test` or `ci`.
- Every change reaches `main` through a PR, which the user reviews and merges. When a branch is ready to push, follow `guidelines/FINISHING_A_BRANCH.md`.
- The git hooks in `.githooks/` block some commits and pushes, and say how to fix it. Never skip them with `--no-verify`.

## Decision Records

- Before changing a design or a process rule, run `node scripts/decisions/decision-index.mjs --area <a part's name, or process>` and read the records that apply.
- A decision gets a record when there was a real alternative, and someone without the reason could undo it or build against it at a real cost. Name the ones a plan needs, for the user to confirm with the plan, and ask about any that come up later.
- In an HLD or LLD, the test is instead whether a later feature would have to follow the decision, such as designing for desktop first. If not, it stays in the design, such as a limit on one form's input.
- When asking the user to approve an HLD or LLD, list its decisions that need or already have a record, or say "none" and why. Once it's approved, write the records, link to them from the design, and fill in its "Decision records" line and its status, all in one commit.
- Add the record in the same PR as the change, from `documentation/templates/decision-record.md`, which says where it goes.
- Don't write a decision down while it's still being discussed. Once it's settled and work starts, record it in the task section first.
- Don't rewrite an accepted record. A changed decision gets a new one, and the old one's status names it.

## Changing these rules

Before adding a rule here or to `CLAUDE.md`, try in order: deleting one, an automatic check, a file loaded on demand. Write what stays as one rule per bullet, without reasoning.

## Technology and Architecture Choices

- Choose the smallest solution that meets current needs and can be extended for planned features without being undone. Add no abstraction, dependency or infrastructure before it's needed.
- When several tools meet a need, prefer the stable and mature one.
- When unsure whether the simpler choice will hold, describe the trade-off and the future features behind it, and ask before committing to it.

## Commands

Run from the repository root; each part's `AGENTS.md` lists its own.

```bash
scripts/setup.sh           # once in each new clone: turns on the git hooks
{{COMMANDS}}
scripts/check-process.sh   # tasks, decision records, design docs, doc paths and CI jobs
```
