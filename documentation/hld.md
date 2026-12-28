# New project skill — HLD

Status: draft

## Context

A way of working with an AI agent grew while one application was being built: task files, decision records, design docs, a branch and PR flow, checks that block mistakes, and skills that turn feedback into lasting guards. Little of it is about that application. The same process would help any project from its first day, but it could only be reused by copying files by hand and removing what was specific to the original.

This design is for a personal skill that sets up a new application project with that process, on any stack, or adds a part to a project that already has it.

**Existing public skills.** The closest found in December 2026 is `ai-literacy-superpowers`, a plugin that also sets up agent guides, hooks and CI. It's much broader (41 skills, by its README) and brings its own method and vocabulary. Several community skills named `harness-engineering` set up agent guides and checks, but none was found that covers this whole process. Adopting one would mean replacing a process already proven in use. One idea is shared: comparing a project's files with the current template.

## Decisions

### A personal skill in its own repo, which copies proven files

The skill works in an empty folder and has its own git repo. Proven files are copied, with marked gaps for what differs between projects. The agent writes only what depends on the project.

**Why:** copied files behave the same in every project, and most have already been tested in real use.

**Rejected:**
- A template repo. It can't ask about the project or write the parts that depend on the stack.
- Having the agent write everything from a description. Each project would get new, unproven versions of the same files.

### The skill's repo has a smaller process of its own

- `main` changes only through a PR with passing checks, which the user merges.
- CI runs the copied scripts' own tests. It also builds a small sample project from the copied files and example settings, and runs all the process checks on it, which catches a file that works alone but not with the others.
- CI can't test the interview, the plan or what the agent writes. A PR that changes one of them names the throwaway project it was tried on.
- GitHub issues are the task list, since improvements arrive as issues. The repo keeps its HLD, LLD and decision records.

The repo is set up by hand, since the skill can't set up its own.

**Why:** a mistake in the skill is copied into every project created after it.

**Rejected:** the full process, with task files. The repo has no application, and would have two task lists.

### The starting files are adapted in the skill's repo

Most of the process already exists as files, but they name the project they came from, and some pieces are missing. They're adapted here: the scripts read a settings file, the blocking checks become git hooks, and secret scanning, the setup script and the final CI job are added. The skill's CI and the throwaway projects test the result. Existing projects can take it over afterwards.

**Rejected:** making and proving every change in an existing project first. The changes would get real use before being copied, but the skill would wait for a long list of work in another repo.

### The skill is installed once and updated with git

The user clones the skill's repo and links it into Claude Code's folder for personal skills, `~/.claude/skills/`, so it's available in every folder. `git pull` in the clone updates it. Projects that were already set up don't change. The LLD confirms the exact commands.

### The skill looks at the folder before deciding what to do

It tells the user what it found, then follows one of four paths, checked in this order:

| What it finds | What it does |
|---|---|
| **A saved plan** from a setup that didn't finish | Shows what's done and what's left, and offers to continue (see "The approved plan is saved, so an interrupted setup can continue") |
| **No application code:** an empty folder, or only things like documentation, a README, a license or an empty git repo | Sets up a new project. It reads the documents first, so the interview confirms what they say instead of asking again |
| **Code, with this process in place** | Adds a part. If pieces of the process are missing, it shows them and proposes adding them in the plan |
| **Code, without this process** | Explains what it found and why it can't continue, and changes nothing |

When the case isn't clear, such as a few scripts or an unfinished prototype, it asks. An existing file is never silently overwritten: the plan says whether each one is kept, extended or moved.

**Rejected:**
- Recognizing a project only by a file the skill left there. It would turn away a folder that holds only documentation, and projects that have the process but weren't created by the skill.
- Supporting any existing codebase. Resolving conflicts with its rules and CI, and handling code that fails the new checks, is a different and larger job.

### The approved plan is saved, so an interrupted setup can continue

Right after the user approves the plan, the skill saves it as a file in the project, with its steps as a checklist, and ticks each step once its result is confirmed. When it continues from that file, it first checks that the ticked steps are still true, since files may have changed in between. The file is kept out of git, since what matters later is in the decision records, task files and settings. When the setup ends, the skill asks the user whether to keep or remove it. A kept plan with every step ticked counts as finished, so the skill doesn't offer to continue it.

An interruption before the approval needs nothing, since no file has been created yet.

**Rejected:** working out the progress from the files that exist. It can't tell a finished file from a half-written one, and the choices the user approved would be lost.

### Prerequisites are checked first

A shell script checks what's needed before the interview: the operating system, git, a new enough Node, the secret scanner, and the GitHub CLI, installed and logged in. What the chosen stack needs is checked once it's known, before any file is created.

Everything missing is listed at once, with why it's needed and the command that fixes it. For Node and other tools it can install, the script shows the exact command and runs it only if the user agrees. Otherwise it stops and says how to continue later. Logging in is always the user's step.

The first version supports macOS and Linux, and Windows only inside WSL, because the hooks and setup scripts are shell scripts. On any other system, the check says so and stops.

**Why a shell script:** a Node script can't report that Node is missing.

### Every project needs Node for its process checks

The scripts that check and list tasks, decision records and doc paths are copied as they are, whatever the app's stack. They use only Node's built-in modules, so a project that isn't built with Node needs no `package.json` for them, and the app doesn't depend on them.

Most of them rely on `import.meta.main`, which was added in Node 24.2 and 22.18. On an older version they would do nothing and report success. So the skill checks the version, CI pins it, and the copied scripts must fail with a clear message on a version that's too old.

**Rejected:**
- Rewriting them in each project's language. The checks would be unproven, and improvements couldn't flow back to the skill.
- Rewriting them as shell scripts. Parsing Markdown in shell is fragile, and the current ones work.

### Scripts are identical in every project, and read what differs from one settings file

The settings file lists the application's parts with their folders, and the project's own exceptions to the checks. The skill writes it for each project, and adding a part adds it there. The scripts themselves aren't edited.

**Why:** a script that's the same everywhere has been tested everywhere. The harness review can compare it exactly, and an improvement made in one project fits all of them.

**Rejected:** copying the scripts with gaps to fill. Every project would have its own version, so a real improvement would be hard to tell from a project's own change, and adding a part would mean editing several scripts.

### The skill lists what each part needs, not which tools to use

Every part of an application (a web app, an API, a mobile app) has:

- formatting and linting
- type or static checks
- tests
- a build
- pinned dependency versions
- a way to run it locally
- a CI job
- its own agent guide, guidelines, architecture page and decisions folder

The agent proposes a tool for each need, from the tools' current documentation rather than from memory. A need that doesn't apply is listed in the plan with the reason. A choice with a real alternative gets a decision record in the new project.

**Each part has the same two commands:** one for its fast checks and one for all of them. The git hooks and CI call only these, so adding a part doesn't mean redesigning them.

**Rejected:**
- Ready-made presets for many stacks. They go out of date, and most might never be used.
- Letting the agent choose without a list. A gap, such as a part with no type checks, would go unnoticed.

### Each part's architecture page starts from a template

Every part has an `ARCHITECTURE.md` in its folder, copied from a template with a fixed opening and three sections: its structure, its connections to other parts, and how it works. A part adds its own sections after those. What several parts share goes in `documentation/ARCHITECTURE.md`, and reasons go in decision records. The skill fills in the opening and the connections from the approved plan, and the rest is written as the part is built.

**Rejected:** a strict outline for the whole page. Parts have little in common beyond these sections.

### TypeScript is a visible default, never a silent one

For each part, the interview says that TypeScript is the default and whether it fits, names realistic alternatives, and asks the user to choose. If another stack fits the app better, the agent says so. The approved plan shows the choice.

TypeScript is also the only ready-made preset in the first version. It starts from an existing project's configuration, which has gaps (see "Open questions").

**Rejected:** supporting only TypeScript. The skill could copy more, but it wouldn't fit a native mobile app or a Python service, and the hooks, CI and guides would need reworking to add them later.

### Git hooks live in a committed folder, turned on by a setup script

Git doesn't turn on a project's hooks when it's cloned. The project keeps them in `.githooks/`, and its setup script checks the prerequisites and runs `git config core.hooksPath .githooks`. The skill runs the script once. The README and agent guide say to run it after each new clone.

- **Before a commit:** look for secrets, and block the commit if the scanner isn't installed, with a message that says how to install it. Skipping the check silently would look the same as finding no secrets. Also run the fast checks of the parts that changed.
- **Before a push:** check the branch name, and that a task file was updated.
- **In CI:** repeat the important checks, since hooks can be skipped or never turned on.

Reminders that block nothing stay in the agent's own tool.

**Why:** git hooks also cover commits made by hand and by other agent tools, and turning them on needs nothing beyond git. Of the hooks themselves, only the secret check needs another tool, the scanner.

**Rejected:**
- Hooks in Claude Code. They cover only commits made through it.
- Husky. It ties every project to npm.
- Lefthook or pre-commit. They fit any stack, but add a tool for something git already does.

### In a new repo, the setup goes straight to `main`, and everything after it through a PR

1. The approved plan names the GitHub repo and whether it's public or private. The skill creates it, or uses the one already connected.
2. If `main` has no commits yet, the setup is committed and pushed straight to it. This is the only exception to the PR rule. If `main` already has commits, the setup goes through a branch and a PR.
3. Once the setup is on `main`, the skill turns on the rules that protect it: changes only through a PR, and only when the checks pass. Private repos are an open question below.
4. The app's first HLD and task files are the first PR, which also shows that the protection works (see "Every check is shown to fail").

Adding a part always goes through a branch and a PR.

**Why:** a PR needs a `main` to compare with, and the rules can't require checks that aren't there yet.

**Rejected:** an almost empty first commit, with the setup as the first PR. That PR would be too large to review well, and the user has already approved the plan behind it.

### One final CI job decides whether a PR can be merged

Each part has its own CI job. A final job waits for all the others and passes only if every one succeeded, and the rule on `main` requires only that job. It always runs and checks each result itself, because GitHub counts a skipped job as passing. A check fails if a job in the workflow is missing from the final job's list.

**Why:** GitHub's rule lists required jobs by name. If it listed each part's job, a new part's checks could fail without blocking the merge until someone changed the rule, and nothing in the repo would show that it was forgotten.

**Rejected:** updating the rule on GitHub whenever a part is added. It's a step outside the repo that's easy to miss.

### Every check is shown to fail

For each check, the agent introduces a mistake, confirms that the check fails, and removes the mistake. The result is shown to the user.

The commands and hooks are tested locally. For CI, the agent pushes a mistake to the first PR (or to the PR that adds the part), skipping the hooks for that one push, confirms that GitHub blocks the merge, and removes the mistake before the user reviews the PR. The secret check is the exception: it's tested only locally, so that not even a fake key is pushed.

**Why:** a check that never fails looks the same as one that passes, and the stack-specific checks are new in each project.

### Improvements return to the skill as issues, with a comparison as a backup

- **When it happens:** the feedback skill asks whether an improvement would help any project. If the user says yes, the agent opens a GitHub issue in the skill's repo with the reason, and the skill changes later through its own PR. The issue describes the improvement in general terms and links only to public repos, so it can't expose a private project.
- **As a backup:** each project has a file that lists what was copied and from which version of the skill. The harness review compares those files with the skill's current ones and lists the differences for the user to decide on.

**Rejected:**
- Sharing the files as a package or plugin. Each project adapts its own copy, and an update could break a project nobody is working on.
- Updating the skill from memory. Improvements would get lost.

### Steps are written by goal, then by tool

The skill is built and tested in Claude Code first. Each step says what must be true at its end, then how to do it in Claude Code, so another tool can follow the same steps.

## Flow

**A new project**

1. The user starts the skill in a folder. It checks the prerequisites, looks at the folder, and says what it found.
2. It reads any documents there, then interviews the user about the app, its parts and the stack of each part.
3. It checks what the chosen stacks need.
4. It shows a plan: the parts, the tool for each need and why, the files to copy, write or change, the GitHub settings, and the first tasks. Nothing is created until the user approves it. The approved plan is saved with its steps as a checklist.
5. It copies the process files, writes the stack-specific ones and the CI workflow, and turns on the hooks.
6. It shows that each command and hook fails when it should.
7. It puts the setup on `main` and turns on the rules that protect it.
8. It opens the first PR, with a draft of the app's first HLD and its task files, shows that a failing check blocks the merge, and leaves the PR for the user to review. It then asks whether to keep or remove the saved plan.

**A new part in an existing project**

The same steps on a branch, ending in one PR, with a smaller plan: the new part's folder with its guide, guidelines, architecture and decisions, its two commands, its CI job (added to the final job's list), and any missing pieces of the process. Existing parts aren't changed.

## Reused, extended and new parts

The LLD sorts every file into one of these groups.

| Group | What's in it |
|---|---|
| **Copied as they are** | The scripts for tasks, decision records, design docs and doc paths, with their tests; the doc templates; the secret scanning hook and CI step; the other git hooks; the setup script; the final CI job; and the process decision records |
| **Copied, with gaps to fill** | The root agent guide, the tasks README, the naming and branch guides, the PR template, and the skills for feedback, harness review and finishing a PR |
| **Written for each project** | The scripts' settings file, each part's agent guide, guidelines and architecture page, its checks and CI job, the first HLD and the task files |
| **Used only by the skill** | The prerequisite check, the look at the folder, the interview, the plan and its saved checklist, the list of needs, the TypeScript preset, the test that checks fail, and the list of copied files |

## Out of scope

Postponed:

- Windows without WSL
- Bringing the process into a codebase that doesn't have it
- Bringing later improvements of the skill into existing projects. The list of copied files prepares for this
- Capturing corrections automatically
- Testing how the agent behaves before and after setup
- Presets for stacks other than TypeScript

## Open questions

To answer before the LLD is approved, unless noted:

- **Private repos.** On a free GitHub account, a private repo can't require checks to pass before a merge, and GitHub's own secret scanning isn't included. Should the skill recommend a public repo or a paid plan, or accept that only the hooks and an optional CI result protect a private one? In that case, the skill also can't show that a failing check blocks the merge.
- **Gaps in the TypeScript preset.** The configuration it starts from has a linter only for a web app, and no formatter. Which tools fill the gaps for every kind of TypeScript part?
- **The skill's name and visibility.** Settled first, since the repo can't be created without them.

## Verified by

- Two throwaway projects, one with the TypeScript preset and one on a stack that isn't Node. One of them starts from a folder that holds only documentation.
- In both, every check fails when it should, and a first task goes from its task file to a PR by following only the files the skill created.
- A part added to one of them gets its own guide, guidelines, architecture, decisions, commands and CI job, and the existing parts are unchanged.
- In a codebase without the process, the skill explains why it stops and changes nothing.
- A setup stopped halfway continues from its saved plan, without repeating finished steps or asking the interview questions again.
- With Node missing or too old, the skill offers to install it, and stops if the user declines.
- In a new clone, the setup script turns the hooks on, and a commit with a fake key is blocked. Without the scanner, any commit is blocked with a message that says how to install it.
