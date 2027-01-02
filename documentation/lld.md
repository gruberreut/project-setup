# project-setup — LLD

Status: approved

High-level design: [`hld.md`](hld.md).

## Context

The HLD says what the skill does and why. What the agent does in each step is in `skill/steps/`, and how each script behaves is in the script and its opening comment. This document holds what those files don't say: how they fit together, what one relies on in another, the reasons for the details, and the known limits.

Tool facts below were checked against current documentation and package registries on 2026-12-28.

## The skill's folder and installation

```
skill/                  linked to ~/.claude/skills/project-setup
  SKILL.md              the short list of steps
  steps/                one file per step, read when the step starts
  needs.md              what every part needs, and how to choose tools for it
  scripts/              what the skill runs itself
  project-files/        what's copied into every project
  part-files/           the rule files of a part, copied into it and adapted
  typescript/           the TypeScript preset
tests/                  checks on the skill itself
documentation/          HLD, LLD, decision records
```

**Installing it:**

```bash
git clone https://github.com/gruberreut/project-setup.git ~/dev/project-setup
mkdir -p ~/.claude/skills
ln -s ~/dev/project-setup/skill ~/.claude/skills/project-setup
```

Claude Code supports a link to a skill folder and reads `SKILL.md` from its target. Only `skill/` is linked, so this repo's own rules, tests and documents aren't part of the installed skill. Nothing in the clone goes into a project except the files the skill copies.

**`SKILL.md`** has `disable-model-invocation: true`, so the skill runs only when the user types `/project-setup`. It grants itself no permissions, so Claude Code asks as usual. It stays a short list: after a long conversation is summarized, Claude Code keeps only the first 5,000 tokens of a skill.

**Text after the command** is free text, so nobody has to know the word "part", and `argument-hint` shows an example while the user types. It saves the interview a question.

**The files in `steps/`:** step 7 has one file for each path. Rare cases have files of their own, so that other runs don't read them: `connect-repo.md`, `check-old-commits.md`, `plan-existing-files.md` and `fit-check-rare-cases.md`. `SKILL.md` gives the skill's folder through `${CLAUDE_SKILL_DIR}`, which Claude Code fills in only there, so the other files write `<skill>`.

**Copying** is done by `skill/scripts/copy-files.mjs`, so the agent never retypes a file. Its opening comment lists the options. What other files rely on:

- **Running it again is safe.** It skips files that exist, and decision records whose title is already there, so an interrupted step can be repeated.
- **Some files have a neutral name here,** because Claude Code's documentation doesn't say whether a `SKILL.md` or `AGENTS.md` nested in a skill is loaded as a real one. The script restores the names: `AGENTS.template.md` becomes `AGENTS.md`, the same for `CLAUDE.md` and `SKILL.md`, and `dot-` at the start of a name becomes a dot.
- **A gap is written `{{PROJECT_NAME}}`:** capitals and underscores, with no spaces, which can't be confused with GitHub's `${{ … }}`. `--check-gaps` fails if any is left, or if a file other than a decision record was never copied.
- **`--compare`** is used by the fit check and by a project's harness review.

## Steps

`SKILL.md` lists the eight steps, and each step's file opens with its "Done when" line. Steps 1 to 3 run together and are quick. Slower checks wait until after the interview.

**The version check** treats the skill like any installed tool, so it never comments on the clone's branch or uncommitted changes.

**The PRs are announced twice,** so that none is a surprise: before the plan's approval, and in the message with the open PR's link.

**The message with the PR's link** gives commands for the user's own terminal before it offers to start the app. That's how they'll run it every day, and an app that the agent starts may stop with its session.

**The closing message** comes after the user chose whether to delete the saved plan, so nothing follows the two ways to go on.

## Prerequisites

`check-prerequisites.sh` lists everything that's missing, with the reason and the fix. The minimum versions are also in other files, which have to agree with it:

| Needed | Why this version | Also in |
|---|---|---|
| git 2.41 | The commit hook's secret scan reads every file as text with a setting that an older git ignores without saying so | `setup.sh` |
| Node 24.2, or 22.18 on the 22 line | `import.meta.main`, which the copied scripts rely on | `require-node-version.mjs`, which this script and `setup.sh` run, `fit-check.md`, and this repo's CI, which tests the oldest supported version and one that's too old |
| Gitleaks 8.19 | Earlier versions don't have `gitleaks git` | `setup.sh` |

When GitHub shows no public email, the agent proposes GitHub's no-reply address, which still links the commits to the account.

## Looking at the folder

`look-at-folder.mjs` only reads. It prints facts as JSON, each `yes`, `no` or `unknown`, with what it's based on. The HLD says which path follows from them (see "The skill looks at the folder before deciding what to do").

The script also decides what stops the skill on any path, in `stopReasons`, so that the agent doesn't work it out from the facts. Admin rights aren't in it, because they don't always matter: without them, a new project always stops, but a new part only if the rules on `main` have to change. The fit check looks at that.

### The GitHub repo

`3-look-at-folder.md` and `connect-repo.md` cover each case: no repo yet, one that isn't connected, and one that the skill can't use.

A folder with files is compared with its repo in a temporary clone outside the project, so that nothing in the project changes before the plan is approved. The clone stays until the plan is saved: step 4 reads its documents, step 5 scans its history, and step 6 lists it under "To clean up" and then deletes it.

### Secrets in old commits

If the folder or its GitHub repo already has commits, Gitleaks scans the whole history after the interview, before the plan. The project's CI job scans it all too, and would otherwise fail on every PR. The skill goes on only once the user says that each finding is a false alarm or was revoked, and the plan then lists it in `.gitleaksignore`. Otherwise the skill stops and says what to do. How: `check-old-commits.md`.

### Fit check

`fit-check.md` has the questions, what rules a project out, and which gaps are required or optional. The reasons that aren't there:

- **Each existing part needs its two commands and a CI job with its name,** because the hooks and the CI job check cover every part, not only the new one.
- **The current task check** is run from the skill's folder by `check-task-files.mjs`, a small script that uses the project's own bug number. It catches task files in an older format before the plan replaces the project's scripts.
- **Approved designs without the "Decision records" line are found by reading them,** because the project's own check can be an older version that passes without it, and the skill's can't run in a project without a settings file.

## Interview

`4-interview.md` has the topics and what isn't asked. The reasons that aren't there:

- **What the answers are for:** topics 1 and 2 go in the agent guide, the README, the HLD and the first tasks, and topic 2 also decides the stack. Topics 3 to 5 decide the parts, and each one's tools, tests and CI job. Topic 6 keeps the plan from contradicting what's already decided, and topic 7 is for creating the repo.
- **No idea gets lost.** The plan accounts for every idea in the interview and in the folder's documents. Otherwise, a document that's kept can hold large ideas that nothing tracks.
- **Topic 2 says how the code will be split,** and the part's guide holds it as a rule, so that later sessions follow it too. The TypeScript presets check what the logic folder imports, but no lint rule catches the likelier mistake, logic written inside a component.
- **The summary marks each choice that the user didn't make themselves,** so that none goes unnoticed.
- **Even a single part goes in `apps/` or `packages/`,** so adding a second never moves the first.

## Saved plan

`6-plan.md` has the form of `project-setup-plan.md`. Other files rely on it:

- **The checklist under "Steps"** is how `look-at-folder.mjs` recognizes a setup that didn't finish. Without it, the answer is `unknown`.
- **The steps' titles and "Done when" lines** are copied from `7-set-up-project.md` or `7-add-part.md`, and `continue-setup.md` says how to check each one again.
- **"To clean up"** lists anything temporary before it's created, so `continue-setup.md` can remove it after an interruption.

**The CI workflow is written in step 1 of the plan,** because the agent guide mentions it and each part needs a job in it. Its jobs only call the parts' commands, so it doesn't need them to exist yet. A missing workflow therefore always fails the CI job check.

**The deliberate mistakes** are made by `try-mistakes.mjs`, since making each by hand took the agent many turns. Its opening comment has the options and the format for the agent's own mistakes.

- **The script knows the mistakes** for the process checks, the hooks and the TypeScript preset, whose mistakes are in `preset-mistakes.mjs`. For any other tool, the agent chooses them.
- **They're made in a temporary copy of the project,** so none of them can end up in it. The copy's `origin` is a local repo that stands in for GitHub, since the push hook's task check needs an `origin/main` to compare with.
- **The agent names the parts that have a preset,** as for `copy-files.mjs`. Guessing it from the files could hide a tool that's missing.
- **The script can't tell which tools an unknown command runs.** It prints those commands next to the mistakes that the agent gave, for the agent to compare.

## Settings file

`scripts/process-settings.json`, in git:

```json
{
  "bugTaskNumber": 0,
  "parts": [
    { "name": "api", "folder": "apps/api" },
    { "name": "web", "folder": "apps/web" }
  ],
  "docPathCheck": {
    "extraFiles": ["documentation/ONBOARDING.md"],
    "allowedMissingPaths": [
      {
        "file": "apps/web/guidelines/CONVENTIONS.md",
        "paths": ["PascalCase.tsx"],
        "reason": "Example of a naming pattern"
      }
    ]
  }
}
```

**`bugTaskNumber`** is the number bugs are filed under: with 0, bugs are `0.1`, `0.2` and so on, and no other task can be number 0. Every project gets 0 unless it already numbers its bugs another way. Tasks start at 1, so 0 never clashes with a task, and hardly ever with a numbered heading inside one.

| Worked out from it | Used by |
|---|---|
| A part's decisions are in `<folder>/decisions/` | The decision record scripts |
| The areas a decision can affect: every part's name, and `process` | The decision record scripts |
| A part's commands are `<folder>/check-fast.sh` and `<folder>/check-all.sh` | The commit hook |
| A part's CI job has the part's name | The CI job check |
| The top-level folders, and the ones that can be empty | The doc path check |

What's the same everywhere stays in the scripts, such as the task categories, and the paths that shipped files name on purpose although they don't exist.

`scripts/process-settings.mjs` reads and checks the file for all the other scripts, and stops on anything it doesn't recognize. A part can't be named `process`, or like one of the three CI jobs that every project has.

## The opening lines of a design

Every HLD and LLD in `documentation/techDesign/` opens with three lines after its title, on lines 3, 5 and 7: "Tracked in", "Status" and "Decision records". The templates hold their exact form, and `check-design-docs.mjs` checks it.

**"Decision records"** lists the records of the decisions in this design that a later feature has to follow, including any written before the design, such as during the setup.

- **Only an approved design needs the line.** In a draft the check ignores it, so drafts from before the line still pass.
- **It holds the numbers alone,** since a record keeps its number when it moves to another folder. One number sequence covers `documentation/decisions/` and the parts' folders, so a number names one record. A replaced record still exists, so an old design that names it passes.
- **`none` needs a reason,** in the same form as `Tasks: none — <reason>`.
- **The agent guide has the test** for which decisions get a record, and what the agent does at the approval. Nothing is recorded before that, because the decisions are still being discussed. The guide stays within its budget of 1,500 words.
- **The setup's draft HLD** says `open`, and the MVP's first task settles it.

## Commands and git hooks

**Each part has two scripts,** `check-fast.sh` and `check-all.sh`. `needs.md` says what each runs. The hooks and CI call only these.

**The project has three of its own.** `scripts/check-process.sh` and `scripts/scan-for-secrets.sh` are each called by both the commit hook and CI. `scripts/setup.sh` is run once in each new clone, and turns on the hooks in `.githooks/`. Each script and hook says in its opening comment what it checks.

- **Git tells `pre-push` exactly what's being pushed,** so it checks the right branch, also when that isn't the current one.
- **A change to a shared library runs only its own fast checks** at commit. CI finds what it breaks in other parts.
- **Branch names and task updates are checked only by the hook.** They keep things tidy but don't protect the code.

**Three reminders stay in Claude Code,** and block nothing: `remind-at-commit.mjs`, `notice-git-hooks-are-off.mjs` and `is-review-due.mjs`. They use Node, so projects don't need `jq`. Claude Code runs the notice about git hooks only in a session that starts in the project's top folder.

### When a harness review is due

`is-review-due.mjs` is the only place that decides this. It's next to `context-size.md`, the file it reads, and never asks GitHub. `/finish-pr` runs it, and says what to do with each result. The settings file runs it with `--session-start` when a session starts, is resumed or is cleared, but not when a long conversation is summarized.

- **Due** means that 10 or more PRs were merged since the last review, or that a month has passed since its row's date.
- **The last review's row** is read from the working folder, so an old branch can still show an older review.
- **For a `baseline` row,** PRs merged on the day of the setup don't count.
- **What it misses:** a PR merged with GitHub's rebase option leaves no mark, and neither does one whose number was removed from the subject. A direct push whose subject ends in `(#N)` counts as a PR. `origin/main` is as last fetched, so the reminder can come late. New projects allow only squash merges through PRs, so there, only an edited subject can cause a wrong count.
- **At the start of a session, the line goes to the user, not to the agent,** through the hook's `systemMessage`. The agent might forget to pass it on, or start the review instead of the user's task. The notice about git hooks goes to the agent, since the agent acts on it, so both can appear in one session. The line comes back in each new session until the review's PR is merged.
- **It never disturbs a session.** The command in the settings file drops errors and always succeeds, also without Node or with an old one. The notice about git hooks already reports an old Node.

An existing project that gets a new part doesn't need the reminder, so the fit check doesn't list it as a gap. The harness review's comparison shows it as a difference, like any later improvement.

## CI and GitHub settings

`.github/workflows/pr-checks.yml` runs on every PR to `main` and every push to it. A new push to a PR cancels its earlier run. Runs on `main` are never cancelled.

| Job | What it does |
|---|---|
| One per part, with the part's name | Installs what the part needs, then runs its `check-all.sh` |
| `process-checks` | Runs `scripts/check-process.sh`, and the tests of the copied scripts |
| `secret-scan` | Downloads Gitleaks at a fixed version and verifies its checksum, with `scripts/install-gitleaks-for-ci.sh`, then scans the whole history of the commit being checked, including what was added inside merge commits. Other branches are left out, or a secret on one of them would fail every PR |
| `all-checks-passed` | Always runs, and fails unless every other job succeeded |

**`scripts/check-ci-jobs.mjs`** fails when a part has no job with its name, that job has no step that runs exactly the part's `check-all.sh`, one of the three jobs above is missing or doesn't do its work, a job uses `continue-on-error`, a job is missing from the `needs` of `all-checks-passed` or named there without existing, or `all-checks-passed` lacks `if: always()`. Node can't read YAML without a package, so it reads the file as text and expects a fixed layout: job names indented by two spaces, and `needs` on one line. If it can't find these, it fails and says what it expected.

Only GitHub's own actions are used, at a major version. `.nvmrc` holds the Node version for every project, since the process checks need Node whatever the stack.

**Rules on `main`,** created with `check-main-rules.mjs`:

- A PR is required, with no required approvals, since GitHub doesn't let authors approve their own PR.
- `all-checks-passed` must pass, and only GitHub Actions can report it.
- Force pushes and deleting `main` are blocked, and nobody can bypass the rules.
- Branches don't have to be up to date before merging. The run on `main` shows two PRs that break only together.

**Repo settings:** squash merging only, and branches are deleted after merging.

**`skill/scripts/check-main-rules.mjs`** compares what protects `main` with these rules, both rulesets and the older branch protection. It changes nothing without `--apply`:

- `--apply` alone only creates a ruleset where the repo has none for `main`. An existing one changes only when `--change` names it: its required checks are replaced, missing rules are added, and everything else stays. Whenever something isn't right, the script prints the whole ruleset as it is, so that it can be restored.
- It never changes what the user has to decide: required approvals, who can bypass the rules, branch protection, and an organization's rulesets. It lists them.
- `--new-project` expects all the rules and the repo settings. Without it, a PR and exactly the one check are enough, since a project that gets a part can have its own choices.

**`skill/scripts/wait-for-ci.mjs`** waits for the run of the current branch's last commit, and prints each job's result and the end of the failed logs. It stops before the agent's two-minute limit for a command, and then says that CI hasn't finished. It says that CI passed only when GitHub reports that for exactly this commit.

**The throwaway PR** has one mistake in each part. When a part is added, it's opened only if the rules on `main` change (the HLD says why), and the mistakes are in the new part and in existing parts whose commands or CI job were added. The skill confirms that each part's job and `all-checks-passed` fail, and that GitHub reports the PR as blocked. It never tries to merge.

## A part's rule files

The text is in `skill/part-files/`. It isn't in `project-files/`, because everything there goes in the project's root, and is reported as missing where it isn't copied. "Write a part's rule files" in `7-set-up-project.md` says how it's copied and adapted, and `needs.md` which rules get an automatic check.

**Each rule has one home,** and the other files point to it. `AGENTS.md` has what matters to any change, `CONVENTIONS.md` what holds for any code, and `COMPONENTS.md` what's only about the display. A part without a display doesn't get the last one.

**HTML comments** mark what to adapt, and which rules are only for some parts. The agent deletes them, so `grep '<!--'` shows whether anything is left.

**The folder names** in the text are the ones that the preset's checks use. They're written without backticks or in a code block, because the doc path check fails on a folder that doesn't exist yet.

**The main screen size** is the narrow one, unless the user decided otherwise. Every later feature has to follow another choice, such as desktop first, so it gets a record. The record holds the reason, and the guideline only the rule.

## TypeScript preset

The principle is in decision record 0001: prefer stable, mature tools. The main tools and the reasons for them are in `needs.md` § TypeScript. A React web part adds the lint rules of React Hooks and React Refresh, Stylelint for its CSS, and Testing Library with jsdom for its tests. `.nvmrc` and `engine-strict` fix the Node version. The preset's files are in `skill/typescript/`: `root/`, one complete folder for each kind of part (`react-vite/`, `server/`, `library/`), and `ci-job.yml`, the job that the agent adds to the workflow for each part. Each part has a small source file with a test, so that every check has something to check.

**React with Vite is the only preset for a web part so far.** When another framework is used often enough, it gets a preset: a new folder in `skill/typescript/`, which the copy script finds by itself, the mistakes for its own tools in `preset-mistakes.mjs`, and a part in the sample project.

**Types:**

- **The Vite configuration has a `tsconfig` of its own.** It runs in Node, and its types would otherwise let browser code use Node's features.
- **A library's code is checked without the types of Node or the browser.** That also rejects what both have, such as `console` or `fetch`, because TypeScript has no set of types with only those. Leaving them out is the default because forgetting to add them fails visibly, while forgetting to remove them doesn't.

**Formatting:** Prettier's configuration is YAML because Prettier doesn't accept a comment in a `.json` config. The configuration files in the root are formatted by `npm run format`, but no check covers them.

**Versions:** the preset's `package.json` files hold the versions that passed. Setup takes newer minor and patch versions of them, but never a new major version. Node 26 was the newest long-term version. TypeScript stays on 6.0, because `typescript-eslint` supports only versions below 6.1.

**The checks of the rule files** need no package beyond the preset's tools. The ones that every part shares are in `eslint.rule-files.js`, with the code of the import rule. A React web part's own are in its `eslint.config.js` (which component folder may import which, and fixed values in a `style` prop) and its Stylelint configuration (raw colors, and the raw layer of the tokens). None are in `eslint.config.base.js`, so a new part in a project with an earlier version of the preset gets them without a change to the shared base or to the existing parts.

Where an import leads is checked by a small rule of our own in `eslint.rule-files.js`, because the guide recommends `import()` for heavy features, and ESLint's `no-restricted-imports` doesn't see it. The comments there say what else that rule can't do. What the checks miss:

- **Imports:** a name that's put together while the code runs, and a path that starts with an alias, which the preset doesn't have.
- **The logic folder,** `src/logic/`: logic written outside it isn't caught. The forbidden globals are a list, so a rare one can be missing. Packages that display, store or send data can't be recognized, so each part names its own in `eslint.config.js`. In a library made only of calculations, the folder isn't needed: its type check already rejects the features of Node and the browser in all its code.
- **Fixed values in a `style` prop:** only an object written in the prop itself is checked.

**Not covered:** accessibility linting. `eslint-plugin-jsx-a11y` doesn't declare support for the preset's version of ESLint. The plan of a project with a web part lists this as an unmet need.

## Every file, by group

The groups are the HLD's (see "Reused, extended and new parts"). The files were adapted from the project they came from, and `starting-files/MANIFEST.md`, which isn't in git, says what each one was.

### Copied as they are

In `skill/project-files/`:

- `scripts/`, with the tests: the scripts for tasks (`scripts/tasks/`, `next-number.sh`), decision records, design docs, doc paths, CI jobs, settings, secrets and setup
- `.githooks/`, and in `.claude/`, `settings.json`, `hooks/` and the harness review's `is-review-due.mjs`
- `documentation/templates/`, where only the bug number in the task template is filled in
- the process decision records, in `documentation/decisions/`

**Every `.mjs` script imports `require-node-version.mjs` first.** An older Node doesn't have `import.meta.main`, so a script would do nothing and report success.

**Process decision records** are short, and give reasons that hold in any project. Their numbers aren't preset: they take the next available ones in the project, in the order of the numbers in their names here. Shipped files therefore refer to a record by its title, never by its number.

### Copied, with gaps to fill

Also in `skill/project-files/`. "Fill the gaps" in `7-set-up-project.md` lists the gaps. Some of these files have none, but are in this group because a project can adapt their text:

- the root `AGENTS.md` and `CLAUDE.md`
- `tasks/README.md`, `guidelines/`, and the PR template
- `.github/workflows/pr-checks.yml`, with one job per part, written for its stack
- the skills `finish-pr`, `learn-from-feedback` and `harness-review`, whose `context-size.md` starts with one baseline row

A part's rule files, in `skill/part-files/`, are adapted to the part's technology instead of having gaps: see "A part's rule files".

### Written for each project

`7-set-up-project.md` lists them under "Write the project's own files", "Create a part", "Set up each part's tools" and "Open the first real PR".

### Used only by the skill

`SKILL.md`, `steps/`, `needs.md`, `skill/scripts/`, and `typescript/`, whose files are copied only for TypeScript parts.

### Not shipped

From the original project: `documentation/PROCESS.md`, which is history or about that application, the rows of `context-size.md`, its own lint rules, Storybook, its design tokens, the coverage thresholds, and everything about its database.

## Tests

**This repo's CI** has four jobs, all in the `needs` of its own `all-checks-passed`:

| Job | What it checks |
|---|---|
| `private-files` | The raw material in `starting-files/` and the starting prompt aren't in git |
| `script-tests` | The tests of every script, copied or not, on the newest and the oldest supported Node, and that every script refuses an older one |
| `sample-project` | Copies the files into an empty folder with example settings and a TypeScript part of each kind, and installs the newest versions that the preset allows, as a real setup does. Then runs `setup.sh`, `check-process.sh` and, with `try-mistakes.mjs`, each `check-all.sh`, every mistake that the script knows and the hooks. It also tries what a real setup doesn't need, such as settings that hide a key from the secret scan. The fake key is generated during the test, so it's never in this repo |
| `leftovers` | Fails if a shipped file holds a name from the original project or one of its part folders, or a task number (`§` and a digit). Test files may use task numbers, since they test them |

**CI can't test** the interview, the plan or what the agent writes. The throwaway projects do.

## Verified by

- The CI jobs pass, and each was shown to fail with a deliberate mistake.
- Everything in the HLD's "Verified by".
- A setup continued after stopping in the middle of steps 2, 4 and 7 of the saved plan cleans up what's temporary and finishes.
- With an older version installed, the skill offers the update. With no network, it goes on.
- In a throwaway project, the MVP's HLD is taken to its approval, with a decision that reaches beyond the MVP. The agent proposes its record without being asked, and the approved HLD names it.
- A part is added to a project whose approved design lacks the "Decision records" line, once with a check that the plan replaces and once with one that the project keeps. The fit check lists the design, and the plan gives its line.
- A private repo, a repo whose default branch isn't `main`, a new project in a repo where the user isn't an admin, and a project that uses Husky each stop the skill with an explanation and no changes.
- In a project where a harness review is due, a new session shows the reminder once, and the agent does the task it was given.
- An empty folder with an existing GitHub repo is cloned only after the user's OK, and a project without one gets a new repo.
