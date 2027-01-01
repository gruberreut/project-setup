# project-setup — HLD

Status: approved

## Context

A way of working with an AI agent grew while one application was being built: task files, decision records, design docs, a branch and PR flow, checks that block mistakes, and skills that turn feedback into lasting guards. Little of it is about that application. The same process would help any project from its first day, but it could only be reused by copying files by hand and removing what was specific to the original.

This design is for a personal skill that sets up a new application project with that process, on any stack, or adds a part to a project that already has it. Starting a new project is the main use case. A part can also be added to a project that already has the process. Some situations aren't supported yet: the skill explains why it stops, and support may be added later.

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

**Why:** a mistake in the skill is copied into every project created after it.

**Rejected:** the full process, with task files. The repo has no application, and would have two task lists.

### The starting files are adapted in the skill's repo

Most of the process already exists as files, but they name the project they came from, and some pieces are missing. They're adapted here: the scripts read a settings file, the blocking checks become git hooks, and secret scanning, the setup script and the final CI job are added. The skill's CI and the throwaway projects test the result. Existing projects can take it over afterwards.

**Rejected:** making and proving every change in an existing project first. The changes would get real use before being copied, but the skill would wait for a long list of work in another repo.

### The skill is installed once and updated with git

The user clones the skill's repo and links it into Claude Code's folder for personal skills, `~/.claude/skills/`, so it's available in every folder. Each run first checks whether a newer version is on GitHub, and offers to update before going on. Projects that were already set up don't change.

### The skill looks at the folder before deciding what to do

It tells the user what it found, then follows one of four paths, checked in this order:

| What it finds | What it does |
|---|---|
| **A saved plan** from a setup that didn't finish | Shows what's done and what's left, and offers to continue (see "The approved plan is saved, so an interrupted setup can continue") |
| **No application code:** an empty folder, or one with only things like documentation, task files, decision records, a README, a license or an empty git repo | Sets up a new project. It reads what's there first, so the interview confirms what it says instead of asking again |
| **Code, in a project that fits** (see "A project with code is judged by its current state") | Adds a part. If there are gaps in the process, it shows them and proposes filling them in the plan |
| **Code, in a project that doesn't fit** | Explains what it found and why it can't continue, and changes nothing |

When it isn't clear whether something counts as application code, such as a few scripts or an unfinished prototype, it asks. If the folder isn't connected to a GitHub repo, it asks whether the project has one, and offers to clone it into an empty folder, or to create one if there's none. If it's connected to one, or the user names one, the skill checks that they're an admin of it: only an admin can change its settings and the rules on `main`. A new project needs that, so without it the skill says so and stops before the interview. The user can also say what they want when starting the skill, such as `/project-setup add a mobile app`. The folder still decides the path, and a feature of an existing part is turned away as a normal task. An existing file is never silently overwritten: the plan says whether each one is kept, extended, moved or, for an older version of a process script, replaced.

**Rejected:** a second command for adding a part. It would need a second link to install, and a name that explains what a part is.

**Rejected:** supporting any existing codebase. Resolving conflicts with its rules and CI, and handling code that fails the new checks, is a different and larger job.

### A project with code is judged by its current state

The skill checks whether it can add a part to the project. It only reads files and settings and runs checks the project already has:

| Question | How it's answered |
|---|---|
| **Is the process there?** | Look for the basics: an agent guide, task files, and CI checks on PRs. Then look for the rest: decision records, hooks, and each part's own guide and commands |
| **Does it work today?** | Run the process checks, and look at the latest CI results and the rules on `main` |
| **Can a part be added safely?** | Look for anything that would clash, such as another task system, another tool that manages the git hooks, or CI that can't take another job without a redesign |

It shows what it found, with one of three results:

- **Fits:** the skill goes on to the interview.
- **Fits, with gaps:** the basics are there, they work, and nothing clashes. The plan proposes how to fill the gaps. If the rules on `main` are one of them and the user isn't an admin of the repo, the skill can't fill it, so it says so and stops. It also stops if the user can't push to the repo. An approved design without its line about decision records is a gap too, and the user confirms what the line will say.
- **Doesn't fit:** the basics are missing, something clashes, or the checks already fail.

**Why:** what matters is whether a part can be added now, whoever set the process up.

**Rejected:** recognizing a project by a file the skill left there. It would only show that the skill was used once, not what changed since, and it would turn away projects that have the process but weren't created by the skill.

### The setup aims at the MVP, and the stack at the long run

The interview asks only what's needed to set up the smallest version worth using: what it does, its parts, and what it stores or connects to. Everything that can wait, including parts for later, becomes a task in the project's task list.

**Why:** a new project knows little about its later needs, and a small setup is quicker to finish and review. The task list keeps the rest from being forgotten.

**Rejected:** a deep interview that settles the whole design first. It takes long, and a design is easier to discuss in the draft HLD.

The stack is the exception. The interview also asks what the app may grow into, and each language, framework, build tool and database is weighed against that as well as the MVP. The reasons go in the plan and in each part's decision record. Nothing is added that only a later feature needs.

**Why:** a feature can be added later, but replacing a framework or a database means rewriting what was built on it.

**Rejected:** choosing the stack for the MVP alone. An app that starts behind a login would get a framework that runs only in the browser, even if public pages that must be found in search are the larger idea.

### The setup ends with a next step

The skill's last message tells the user to merge the open PR, then offers two ways to go on: ask "what's next?" and get the next step of the MVP, or list ideas and have them added as tasks. Low-priority tasks are offered only when nothing more important is ready.

**Why:** a finished setup with no next step is easy to leave there. The task list orders categories before priorities, so without the exception, a postponed technical task would come before the MVP's first feature.

**Rejected:** marking every postponed task as blocked by the MVP. Each new idea would need that line too, and one that lacks it would silently come first.

### The approved plan is saved, so an interrupted setup can continue

Right after the user approves the plan, the skill saves it as a file in the project, with its steps as a checklist, and ticks each step once its result is confirmed. When it continues from that file, it first checks that the ticked steps are still true, since files may have changed in between. The file is kept out of git, since what matters later is in the decision records, task files and settings. It's the only file the skill leaves about its own work, and when the setup ends, the skill offers to delete it. A kept plan with every step ticked counts as finished, so the skill doesn't offer to continue it.

An interruption before the approval needs nothing, since the skill hasn't written anything yet. At most, it cloned the project's own repo, with the user's OK.

**Rejected:** working out the progress from the files that exist. It can't tell a finished file from a half-written one, and the choices the user approved would be lost.

### Prerequisites are checked first

A shell script checks what's needed before the interview: the operating system, git, a new enough Node, the secret scanner, and the GitHub CLI, installed and logged in. If git pushes over HTTPS with the CLI's login, that login also needs the `workflow` permission, without which GitHub rejects a push that changes CI files. What the chosen stack needs is checked once it's known, before any file is created.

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

It's the project's own configuration, like a linter's. It's kept in git because CI runs the scripts, and the skill never uses it to decide whether a project fits.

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

### An approved design names its decision records

The first design of an app settles things that every later feature has to follow, such as designing for desktop first. Each of these gets a decision record, and the design links to it. A decision that no later feature has to follow stays in the design.

Every HLD and LLD has a line at its top that lists these records, or says that there are none and why. The agent proposes it when it asks the user to approve the design, and a check fails an approved design without it. The check can't tell whether the list is complete, but the question is always answered, and the user sees the answer.

**Why:** later work reads the decision records, not the designs of other features. A decision that's only in the MVP's design would be missed.

**Rejected:**
- Only a rule in the agent guide. It's easy to miss at the moment when the design is approved.
- Asking only when a branch is finished. By then, the user has already approved the design without seeing the question.

### Every part starts with the same rules, in its technology's terms

The skill holds the text of a part's three rule files: `AGENTS.md`, `guidelines/CONVENTIONS.md` and, for a part with a display, `guidelines/COMPONENTS.md`. The agent copies them, and adapts the wording and examples to the part's technology.

- **A rule is left out only when it has nothing to apply to,** such as a rule about a server in an app that has none. That the project is still small is never a reason. The plan lists every rule left out, with the reason.
- **Rules for server data** are included only if the MVP uses it. Otherwise the task that introduces it holds them, because the skill may not be installed when somebody starts that task.
- **An automatic check covers a rule** wherever the part's own linter can do it without another dependency, such as which folder may import which. This holds for every part, on any stack. The presets bring their checks, and the agent adds them for other parts.

**Why:** most rules are the same for any technology, and they're cheapest to follow from the first file. Agents that wrote these files themselves left most of the rules out.

**Rejected:**
- Letting the agent write the rules for each project. The result is thin, and differs each time.
- Adding rules as the project grows. By then the code already breaks them, and nobody is reminded to add them.
- One file of component rules for the whole project. Two parts can use different frameworks.

### Components are approved one at a time

The agent builds one component, the user looks at it in the running app and approves it, and only then does the agent start the next. This approval is about the component. A commit still needs its own.

**Why:** a wrong choice is cheapest to correct before the next component builds on it.

**Rejected:** approving all the components of a feature together. The first ones set the pattern for the rest, so a late correction changes them all.

### TypeScript is a visible default, never a silent one

For each part, the interview says that TypeScript is the default and whether it fits, names realistic alternatives, and asks the user to choose. If another stack fits the app better, the agent says so. The approved plan shows the choice.

TypeScript is also the only ready-made preset in the first version. It starts from an existing project's configuration, and fills its gaps with ESLint and Prettier for every kind of TypeScript part. The principle behind the choice is to prefer stable, mature tools (decision record 0001).

**Rejected:** supporting only TypeScript. The skill could copy more, but it wouldn't fit a native mobile app or a Python service, and the hooks, CI and guides would need reworking to add them later.

### Git hooks live in a committed folder, turned on by a setup script

Git doesn't turn on a project's hooks when it's cloned. The project keeps them in `.githooks/`, and its setup script checks the prerequisites and runs `git config core.hooksPath .githooks`. The skill runs the script once. The README and agent guide say to run it after each new clone.

- **Before a commit:** look for secrets, and block the commit if the scanner isn't installed, with a message that says how to install it. Skipping the check silently would look the same as finding no secrets. Also run the fast checks of the parts that changed, and the checks of tasks and docs.
- **Before a push:** block a push to `main`, and check the branch name, and that a task file was updated.
- **In CI:** repeat the important checks, since hooks can be skipped or never turned on.

Reminders that block nothing stay in the agent's own tool.

**Why:** git hooks also cover commits made by hand and by other agent tools, and turning them on needs nothing beyond git. The hooks themselves use only the scanner, Node and the tools of the parts.

**Rejected:**
- Hooks in Claude Code. They cover only commits made through it.
- Husky. It ties every project to npm.
- Lefthook or pre-commit. They fit any stack, but add a tool for something git already does.

### Projects don't depend on an editor

The skill adds no file that only one editor or IDE reads. An agent's rules go in `AGENTS.md`, and the checks that block are git hooks and CI. If a new project's folder already has rules for one editor, such as `.cursorrules`, the plan says which move to `AGENTS.md`, and the original is deleted only if the user approves that. If it couldn't be restored from git after the setup, the plan says so and offers a copy outside the project. A file that something else reads too stays, such as Copilot's instructions, which GitHub also uses. The plan then proposes changes to its rules that conflict with the process. The files for Claude Code (`CLAUDE.md` and `.claude/`) belong to the agent, which runs next to any editor.

**Why:** the user can change editors, or use several, without the project behaving differently. Rules in two places also drift apart, and could contradict the process.

**Rejected:** keeping a copy of the rules for each editor. Every change would have to be made in all of them.

### In a new repo, the setup goes straight to `main`, and everything after it through a PR

1. The approved plan names the GitHub repo, which is public. The skill creates it, or uses the one already connected.
2. If `main` has no commits yet, the setup is committed and pushed straight to it. This, with any fixes from step 3, is the only exception to the PR rule. If `main` already has commits, the setup goes through a branch and a PR.
3. CI also runs on every push to `main`, so it checks the setup right away. If it fails and `main` started empty, the skill fixes it directly on `main`, which isn't protected yet. Otherwise, the fix goes through a PR too.
4. Once CI passes on `main`, the skill turns on the rules that protect it: changes only through a PR, and only when the checks pass.
5. A throwaway PR shows that the protection works (see "Every check is shown to fail").
6. The app's first HLD and task files are the first real PR.

Adding a part always goes through a branch and a PR. If the project has no final CI job, or no rules on `main` that require it, that's a gap filled with the same PR: it adds the job, and the skill turns on or changes the rules while the PR is open, with the user's OK. Other open PRs then can't be merged until that PR is merged and they're updated from `main`, so the skill says so first.

**Why:** a PR needs a `main` to compare with. The rules come after the setup because a rule that requires a check blocks every PR that doesn't have it. Running CI on `main` also catches two PRs that each pass alone but fail together.

**Rejected:** an almost empty first commit, with the setup as the first PR. That PR would be too large to review well, and the user has already approved the plan behind it.

### One final CI job decides whether a PR can be merged

Each part has its own CI job. A final job waits for all the others and passes only if every one succeeded, and the rule on `main` requires only that job. It always runs and checks each result itself, because GitHub counts a skipped job as passing. A check fails if a job in the workflow is missing from the final job's list.

**Why:** GitHub's rule lists required jobs by name. If it listed each part's job, a new part's checks could fail without blocking the merge until someone changed the rule, and nothing in the repo would show that it was forgotten.

**Rejected:** updating the rule on GitHub whenever a part is added. It's a step outside the repo that's easy to miss.

### Every check is shown to fail

For each check, the agent introduces a mistake, confirms that the check fails, and removes the mistake. The result is shown to the user.

The commands and hooks are tested locally. For CI in a new project, the agent opens a throwaway PR with a mistake, skipping the hooks for it, confirms that GitHub blocks the merge, then closes the PR and deletes its branch. The secret check is the exception: it's tested only locally, so that not even a fake key is pushed.

When a part is added, the throwaway PR is opened only if the rules on `main` change. Its branch then starts from that part's branch, so the new CI job is tested too. If the rules are already right, these show most of what it would:

- Each mistake makes the part's own command fail locally, and a script checks that the part's CI job runs exactly that command, can't ignore its failure, and is in the final job's list.
- The PR that adds the part shows that the new job and the final job run on GitHub and pass.
- The skill reads the rules on `main`, which must require a PR and the final job.

**Given up:** without the throwaway PR, nobody sees the new part's job fail on GitHub, nor the job of an existing part that lacked one. A check that catches a mistake locally but passes in CI, such as a tool that behaves differently there, goes unnoticed. In a project that the skill didn't set up, the rules are read but not seen to block a merge, and a final job of its own that passes even when another job fails isn't noticed. That's accepted, because there are hardly any such projects: one that the skill set up has its final job, which a throwaway PR already tested.

**Why:** a check that never fails looks the same as one that passes, and the stack-specific checks are new in each project. When a part is added and the rules stay the same, a throwaway PR adds little for its cost: another run of CI to wait for, and a closed PR that the user has to understand.

**Rejected:** pushing the mistake to the first real PR, or to the one that adds the part. The mistake would stay in that PR's commits, and would reach the history of `main` unless the project squashes its PRs.

### Improvements return to the skill as issues, with a comparison as a backup

- **When it happens:** the feedback skill asks whether an improvement would help any project. If the user says yes, the agent opens a GitHub issue in the skill's repo with the reason, and the skill changes later through its own PR. The issue describes the improvement in general terms and links only to public repos, so it can't expose a private project.
- **As a backup:** the harness review compares the project's process files with the skill's current ones and lists the differences for the user to decide on.

**Rejected:**
- Sharing the files as a package or plugin. Each project adapts its own copy, and an update could break a project nobody is working on.
- Updating the skill from memory. Improvements would get lost.
- A file in each project that lists what was copied and from which version of the skill. The comparison works without it.

### Steps are written by goal, then by tool

The skill is built and tested in Claude Code first. Each step says what must be true at its end, then how to do it in Claude Code, so another tool can follow the same steps.

## Flow

**A new project**

1. The user starts the skill in a folder. It checks for a newer version of itself and the prerequisites, looks at the folder, and says what it found.
2. It reads any documents and task files there, then interviews the user about the app, its MVP, the parts the MVP needs and the stack of each part.
3. It checks what the chosen stacks need, and looks for secrets in any old commits.
4. It shows a plan: the parts, the tool for each need and why, the files to copy, write or change, the GitHub settings, and the first tasks. Nothing is created until the user approves it, except a clone of the project's own repo that they agreed to. The approved plan is saved with its steps as a checklist.
5. It copies the process files, writes the stack-specific ones and the CI workflow, and turns on the hooks.
6. It shows that each command and hook fails when it should.
7. It puts the setup on `main`, waits for CI to pass there, and turns on the rules that protect it.
8. It shows that a failing check blocks a merge, with a throwaway PR that it then closes.
9. It opens the first real PR, with a draft of the app's first HLD and its task files, and leaves it for the user to review. It then offers to delete the saved plan, and says how to go on: ask "what's next?" or list ideas for tasks.

**A new part in an existing project**

After the fit check, the same steps on a branch, ending in one PR for the user to review, with a throwaway PR only if the rules on `main` change, and with a smaller plan: the new part's folder with its guide, guidelines, architecture and decisions, its two commands, its CI job (added to the final job's list), and whatever fills the gaps the fit check found. Existing parts change only to fill gaps listed in the approved plan.

## Reused, extended and new parts

The LLD sorts every file into one of these groups.

| Group | What's in it |
|---|---|
| **Copied as they are** | The scripts for tasks, decision records, design docs and doc paths, with their tests; the doc templates; the secret scanning hook and CI step; the other git hooks; the setup script; the final CI job; and the process decision records |
| **Copied, with gaps to fill** | The root agent guide, the tasks README, the naming and branch guides, the PR template, the skills for feedback, harness review and finishing a PR, and each part's agent guide and guidelines |
| **Written for each project** | The scripts' settings file, each part's architecture page, its checks and CI job, the first HLD and the task files |
| **Used only by the skill** | The prerequisite check, the look at the folder, the fit check, the interview, the plan and its saved checklist, the list of needs, the TypeScript preset, and the test that checks fail |

## Out of scope

Postponed:

- Private GitHub repos. On a free account, they can't require checks to pass before a merge. If the connected repo is private, the skill says so and changes nothing
- Projects on GitLab, Bitbucket or another host than GitHub. The skill says so and changes nothing
- Migrating a project from Husky or another tool that manages git hooks
- Windows without WSL
- Bringing the process into a codebase that doesn't have it
- Bringing later improvements of the skill into existing projects, beyond the gaps that the fit check looks for
- Capturing corrections automatically
- Testing how the agent behaves before and after setup
- Presets for stacks other than TypeScript

## Open questions

None. The two raised here, private repos and the gaps in the TypeScript preset, were settled while planning the LLD.

## Verified by

- Two throwaway projects, one with the TypeScript preset and one on a stack that isn't Node. One of them starts from a folder that holds only documentation and a few task files.
- In both, every check fails when it should, and a first task goes from its task file to a PR by following only the files the skill created.
- A part added to one of them gets its own guide, guidelines, architecture, decisions, commands and CI job, and the existing parts change only to fill gaps listed in the approved plan.
- A web part with React and one with another framework each get the rules in their framework's terms. Only the rules that the plan lists are missing.
- In both, the user approves a first component before the next one is started.
- With some of the process removed from one of them, but not the basics, the fit check lists the gaps and the plan proposes filling them.
- An approved design without its line about decision records fails the check. When a part is added to a project with such a design, the plan shows the line to add, and nothing changes before the user approves it.
- In a codebase without the process, and in a project whose process checks fail, the skill explains why it stops and changes nothing.
- A setup stopped halfway continues from its saved plan, without repeating finished steps or asking the interview questions again.
- With Node missing or too old, the skill offers to install it, and stops if the user declines.
- In a new clone, the setup script turns the hooks on, and a commit with a fake key is blocked. Without the scanner, any commit is blocked with a message that says how to install it.
