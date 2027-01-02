# project-setup — LLD

Status: approved

High-level design: [`hld.md`](hld.md).

## Context

The HLD says what the skill does and why. This document settles the details needed to build it: the skill's files, its steps, what each project receives, and how all of it is tested. Nothing is built until it's approved.

Starting a new project is the main use case. A part can also be added to a project that already has the process. Some situations aren't supported yet: the skill explains why it stops, and support may be added later.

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

**`SKILL.md`** has `disable-model-invocation: true`, so the skill runs only when the user types `/project-setup`. It grants itself no permissions, so Claude Code asks as usual. It stays a short list: after a long conversation is summarized, Claude Code keeps only the first 5,000 tokens of a skill. It tells the agent to read a step's file again whenever it starts or continues that step.

**Text after the command** says what the user wants, such as `/project-setup add a mobile app`. It's free text, so nobody has to know the word "part", and `argument-hint` shows an example while the user types. The folder still decides which path is followed, and the text saves the interview a question. Without application code, the skill says that there's nothing to add to yet, and asks whether the application is in a GitHub repo, or whether to set up a new project. A setup that didn't finish is finished first, without the request. A feature of an existing part is a normal task: the skill says so and stops.

**The files in `steps/`:** `1-check-version.md`, `2-check-prerequisites.md`, `3-look-at-folder.md`, `4-interview.md`, `5-check-dependencies.md`, `6-plan.md` and `8-finish.md`. Step 7 has one file for each path, `7-set-up-project.md` and `7-add-part.md`. `continue-setup.md` continues a saved plan, and `fit-check.md` checks a project that has code. Four files hold rare cases, so that other runs don't read them: `connect-repo.md`, for a repo that the folder isn't connected to or doesn't have the commits of, `check-old-commits.md`, for secrets in old commits, `plan-existing-files.md`, for existing files that the plan does more with than keep or extend, and for a new part's gaps, and `fit-check-rare-cases.md`, for what a project set up by this skill shouldn't have, such as another hook tool, and for a user who isn't an admin. `SKILL.md` gives the skill's folder through `${CLAUDE_SKILL_DIR}`, which Claude Code fills in only there, so the other files write `<skill>`.

**Copying** is done by `skill/scripts/copy-files.mjs`, so the agent never retypes a file:

- It refuses to overwrite a file that exists, and lists the ones it skipped. The only exceptions are files that the approved plan marks as replaced, and the script accepts only files in `scripts/` as such: any other file can hold the project's own rules, so the agent extends it instead. If one of those is a link, the link is replaced, not the file it points to.
- Some files have a neutral name here, because Claude Code's documentation doesn't say whether a `SKILL.md` or `AGENTS.md` nested in a skill is loaded as a real one. The script restores the names: `AGENTS.template.md` becomes `AGENTS.md`, the same for `CLAUDE.md` and `SKILL.md`, and a `dot-` folder gets its dot.
- It gives each process decision record the next available number, after any in the project or on its remote branches. Files that git ignores don't count. A record whose title is already there is skipped, so repeating the step adds no duplicates.
- A gap is written `{{PROJECT_NAME}}`: capitals and underscores, with no spaces, which can't be confused with GitHub's `${{ … }}`. After the gaps are filled, `copy-files.mjs --check-gaps` fails if any is left, or if a file other than a decision record was never copied.
- `copy-files.mjs --typescript <kind>:<folder>` copies the TypeScript preset instead: what all parts share into the root, and a `react-vite`, `server` or `library` part into its folder, with its name filled in. It can be repeated, and works with `--check-gaps`. `--typescript root` copies only the shared files, for a TypeScript part that has no preset. Two parts can't have the same name.
- `copy-files.mjs --compare` lists the process files that are missing in a project or differ from the skill's. The harness review uses it.

## Steps

| # | Step | Done when |
|---|---|---|
| 1 | **Check for a newer version** | The skill is current, or the user chose to go on, or it couldn't be checked |
| 2 | **Check the prerequisites** | Everything needed is installed and logged in |
| 3 | **Look at the folder and its GitHub repo** | The user knows what was found, and which path is followed |
| 4 | **Interview** | The user confirmed the summary of everything that was chosen |
| 5 | **Check what the plan depends on** | Every tool the chosen stacks need is installed, and any secret found in old commits is settled |
| 6 | **Plan** | The user approved the plan, and it's saved |
| 7 | **Carry out the plan** | Every step in the saved plan is ticked |
| 8 | **Finish** | The user has the link to the open PR, chose whether to delete the saved plan, and then got the closing message with the two ways to go on |

**Steps 1 to 3 are quick.** Their scripts run together, and the user gets one short message, plus a question only where one is needed. Slower checks wait until after the interview.

**The version check** treats the skill like any installed tool. `check-for-update.sh` runs `git fetch` in the clone, without ever waiting for a password, and checks whether the installed version contains the latest `origin/main`.

- **Current:** it says nothing.
- **Newer version available:** it says so and offers to update. If the user agrees, it runs `git merge --ff-only origin/main` and asks them to type `/project-setup` again, so the new version loads. If they decline, it goes on.
- **Can't check or can't update:** it says so in one line and goes on.

It never comments on the clone's branch or uncommitted changes.

**The PRs are announced twice,** so that none is a surprise: before the plan's approval, and in the message with the open PR's link. The user hears which one fails on purpose and stays in GitHub's list as closed, and which they review and merge.

**The message with the PR's link** also says how to see the app running: the commands to copy, the address, and what should appear. The agent gives only commands that it ran itself, and offers to start the app instead. The exception is an existing part that needs a database or secrets that the agent doesn't have: its documented command is given, marked as not tried. If the agent started the app and it's still running at the end, the closing message says so and how to stop it. The user's own terminal comes first, since that's how they'll run it every day, and an app that the agent starts may stop with its session.

**The closing message** comes last, after the user chose whether to delete the saved plan, so nothing follows the two ways to go on:

1. Review and merge the open PR.
2. After the merge, open a new session in the folder, so the project's agent guide is loaded, and type `/finish-pr`. It switches the folder from the PR's branch to an up-to-date `main`, deletes the merged branch, and says when a harness review is due. The message explains this in a sentence, and says to type it after each later merge too. If an existing project has no such skill, the message gives `git switch main` and `git pull` instead.
3. Then do one of two things:
   - **Start building:** ask "what's next?". The message names the task this will give.
   - **Add ideas:** list whatever comes to mind, in any order. The agent turns them into tasks, following `tasks/README.md`.

Before sending it, the skill runs `task-index.mjs`. In a new project, the first task listed must be a step of the MVP. If it isn't, the skill corrects the task files in the open PR. When a part was added, the message names whatever the project's own task list gives.

## Prerequisites

`check-prerequisites.sh` is a shell script, since it must be able to say that Node is missing. It lists everything missing at once, with the reason and the command that fixes it.

| Needed | Checked by | Why |
|---|---|---|
| macOS, Linux, or Windows inside WSL | `uname` | The hooks and setup scripts are shell scripts |
| git 2.41 or later, with a name and email set | `git --version`, `git config` | The commit hook's secret scan reads every file as text with a setting that an older git ignores without saying so. Commits need the name and email |
| Node 24.2 or later, or 22.18 or later on the 22 line | `node --version` | `import.meta.main`, which the copied scripts rely on |
| Gitleaks 8.19 or later | `gitleaks version` | The secret check; earlier versions don't have `gitleaks git` |
| GitHub CLI, logged in | `gh api user` | Creating the repo, PRs and rules |
| The `workflow` permission, only when git pushes over HTTPS with the CLI's login | The scopes in GitHub's answer to `gh api user` | GitHub otherwise rejects a push that changes CI files |

Tools are installed only after the user agrees to the exact command. Logging in is always the user's step.

- **No connection isn't a missing login.** `gh auth status` reports both as an invalid login, so the script asks GitHub directly and says which one it is. Either way, the setup can't go on yet.
- **Git pushes with the CLI's login** when the CLI's git protocol is `https` and git's credential helper for `https://github.com` is the CLI's. Only then is the permission checked. GitHub doesn't list what a fine-grained token may do, so the script then says that it couldn't check, and the setup goes on.
- **Git's missing name and email come from the GitHub account,** and the user confirms them. Without a public email there, the agent proposes GitHub's no-reply address, which still links the commits to the account.
- **The fix is a Homebrew command** when Homebrew is installed. Otherwise it's the tool's official page, since the packages of many Linux systems are too old.

A chosen stack may need more, or a newer Node. Step 5 checks that before the plan.

## Looking at the folder

`look-at-folder.mjs` only reads. It prints facts as JSON, each `yes`, `no` or `unknown`, with what it's based on. The first path that matches is followed:

1. **`project-setup-plan.md` exists with an unticked step:** offer to continue.
2. **No application code:** set up a new project. Documents, task files, a README, a license or an empty git repo don't count as code. When it's unclear, the agent asks.
3. **Code:** run the fit check.

**What stops the skill on any path** is decided by the script too. `stopReasons` gives what was found, why it stops the skill and what the user can do, so the agent doesn't work it out from the facts. Admin rights aren't in it, because they only stop a new project.

How the script decides:

- **An unticked step** is one in the checklist under the plan's "Steps" heading. Without that checklist, the answer is `unknown`.
- **Application code** is `yes` when there's both a project file, such as `package.json` or `go.mod`, and source files. Only one of them, or a file the script doesn't recognize, is `unknown`. Hidden files and folders count as settings. Dependencies and what git ignores are left out.
- **The GitHub repo** is the one that `origin` points to, or the only remote. With several remotes and no `origin`, it's `unknown`. A remote that isn't on github.com is reported as not connected, with its address, and the skill stops (see "The GitHub repo").
- **An empty GitHub repo** has no default branch yet, so whether it's `main` is `unknown`. So is anything about a repo that can't be reached.
- **Whether the user is an admin** comes from the permission that GitHub reports for them. A lower one is `no`, and a missing or unrecognized one is `unknown`.

### The GitHub repo

If the folder isn't connected to a GitHub repo, the skill asks whether the project already has one:

| Answer | What happens |
|---|---|
| **No** | The skill offers to create it. Its name is settled in the interview, the plan lists it, and it's created when the setup is pushed. A folder without git gets `git init` after the plan is approved |
| **Yes, and the folder is empty** | The skill offers to clone the repo into it, then looks at the folder again |
| **Yes, and the folder has files** | The skill compares them with the repo's files, using a temporary clone outside the project, and shows what differs. The plan says how they're brought together, and the user decides on each file that differs |
| **Yes, and the folder has its own git history, unrelated to the repo's** | The skill stops and explains, because joining two histories is risky |

**Before cloning or comparing,** the skill looks the repo up with `gh repo view`, and stops with an explanation if it's private or its default branch isn't `main`. The same goes for a repo that's already connected.

**Admin rights** are checked in the same call, because only an admin can change the repo's settings and the rules on `main`. Without them, a new project stops before the interview. The application may be only on GitHub, when the folder is empty, behind or on another branch. So the skill lists the repo's files before it stops, since adding a part needs admin rights only if the rules have to change.

**A remote that isn't on github.com,** such as one on GitLab or Bitbucket, stops the skill: it explains that it works only with GitHub, and changes nothing. The PRs, checks and rules it sets up are GitHub's.

**Connecting a folder without git to a repo with commits** happens after the plan is approved: `git init -b main`, add the remote, fetch, then `git reset origin/main`. This starts the local `main` from the repo's history without touching the files in the folder. Files that only the repo has are then restored from it.

Cloning into the folder is the one change made before the plan is approved, so it needs its own OK.

### Secrets in old commits

If the folder or its GitHub repo already has commits, Gitleaks scans the whole history after the interview, before the plan. For a repo that isn't connected yet, it scans the temporary clone. The CI job scans it all too, and would otherwise fail on every PR. The skill shows each finding, without the secret itself, and goes on only once the user says that it's a false alarm or that the secret was revoked. The plan then lists those findings in `.gitleaksignore`. Otherwise the skill stops and says what to do.

### Fit check

**Doesn't fit**, if any of these is true:

| Question | What rules it out |
|---|---|
| **Is the process there?** | No root agent guide, no task files in the format of `tasks/README.md`, or no GitHub Actions workflow that runs checks on PRs |
| **Does it work today?** | One of the project's process checks fails, its task files fail the skill's current task check, or the latest finished CI run on `main` failed (on the last merged PR, if CI doesn't run on `main`) |
| **Can a part be added safely?** | Another task system is in use, another tool manages the git hooks, or PR checks are split across workflows or run outside GitHub Actions |

A final job can wait only for jobs in its own workflow, which is why split workflows are ruled out.

**Fits, with gaps**, if nothing above applies but something is missing:

- **Required for a new part:** the settings file with the scripts that read it, the git hooks, the secret scan, the final CI job, and rules on `main` that require a PR, exactly the check `all-checks-passed`, and no approval. Each existing part also needs its two commands and a CI job with its name, because the hooks and the CI job check cover every part. If the user declines one, the skill stops. A process check or CI run that fails only because one of these is missing counts as that gap, not as a failure. If it reports anything else too, the project doesn't fit.
- **Optional:** the process decision records, or an existing part without its own guide or architecture page. If a guide names the missing file and `check-doc-paths.mjs` fails because of that, it's required. An existing part without `guidelines/COMPONENTS.md` or without some of the rules isn't a gap, and isn't changed.
- **Approved designs without the "Decision records" line** (see "The opening lines of a design"): required if the plan adds or replaces `check-design-docs.mjs`, or if the project's own check already asks for the line, since the checks fail without it. Otherwise it's optional, and a project that declines it keeps its check and its designs as they are.

**Fits**, if nothing is missing.

- **The current task check** is run from the skill's folder by `check-task-files.mjs`, a small script that uses the project's own bug number. It catches task files in an older format, such as many finished tasks in one archive file, before the plan replaces the project's scripts. The skill names the files to convert first.
- **Designs without the line are found by reading them,** with one command in `fit-check.md` that prints each design's status and its "Decision records" line. An approved design has the gap unless its line 7 has one of the two valid forms. The project's own check can be an older version that passes without it, and the skill's can't run in a project without a settings file.
- **The user confirms what each line will say.** The fit check only names the designs. The agent then reads each one, and the plan gives its exact line, any record to write first, and the decisions that stay in the design, for the user to approve or correct. If the agent can't tell whether a decision reaches beyond its design, it asks. The design stays approved, since nothing else in it changes.
- **The line comes with what keeps it in use:** a plan that fills this gap, or that adds or replaces the check, also brings the current check with its test, the line in both design templates, and the agent guide's rules about it. Otherwise the next design would start without the line.
- **`unknown` is never a yes.** The agent shows what it found and asks. It also asks about anything a script can't judge, such as whether open GitHub issues are a second task system.
- **A gap in the rules on `main` needs an admin.** If the user isn't one, the skill shows the result and stops before the interview. If the rules are right, it goes on, as long as the user can push to the repo. GitHub doesn't show the older kind of rule in full to others, so what it leaves out is unknown.
- **A temporary problem isn't a result.** With uncommitted changes, an out-of-date `main`, a setup PR that's still open or no network, the skill says what to fix and stops.
- **The parts' own tests aren't run,** since they may need installs or a database. CI's result is used.
- **Husky, Lefthook, pre-commit or another hooks folder:** git uses one hooks folder at a time, so ours would silently turn the others off, or the reverse. The skill explains that it uses git's own hooks for the same purpose, suggests migrating first, and stops. The migration is separate work with its own PR.

## Interview

One topic at a time. The wording adapts to the app, and anything a document in the folder already answers is only confirmed.

| # | Topic | What it's used for |
|---|---|---|
| 1 | What the app does, and who it's for | The agent guide, the README and the HLD |
| 2 | The MVP: the smallest version worth using, what can wait, and what the app may grow into | The HLD, the first tasks and the choice of stack |
| 3 | How people use the MVP: web, phone, command line or other programs | The agent proposes only the parts the MVP needs, and the user confirms them |
| 4 | What the MVP stores or connects to | Each part's needs, its tests and its CI job |
| 5 | The stack of each part, one question per part | TypeScript is named as the default, with whether it fits and any widely used alternatives. For a web part in TypeScript, the same goes for its framework and build tool, with React and Vite as the default |
| 6 | Anything already decided or required, such as hosting | So the plan doesn't contradict it |
| 7 | The project's name, and the name of its GitHub repo if there's none yet | Creating the repo, which is public |

- **What can wait becomes a task.** That includes ideas mentioned in passing and parts for later: "a mobile app someday" becomes a low-priority task to add that part with the skill, and the HLD lists it as postponed.
- **No idea gets lost.** The plan accounts for every idea in the interview and in the folder's documents: each is in a task, or listed as left out with the reason, and the user sees both before approving. Otherwise, a document that's kept can hold large ideas that nothing tracks. The HLD's "Out of scope" keeps the ones left out, since the plan may be deleted. For a new part, this covers only the interview and what the documents say about that part, and the ideas left out go in the task of its first feature.
- **The MVP becomes `p1` tasks,** small enough for one PR each, with "Blocked by" where one needs another. The first is usually the LLD of the first feature, since design comes before code. What can wait is `p3`.
- **If the project is past its MVP,** topic 2 asks about the next milestone.
- **Topic 2 also says how the code will be split:** business logic stays separate from display components, in a folder of its own from its first file. It's information, not a question, and it's left out for an app that shows people nothing. The part's guide holds it as a rule, so that later sessions follow it too. The TypeScript presets check what the logic folder imports, but no lint rule catches the likelier mistake, logic written inside a component.
- **The stack is chosen for the long run,** while the parts and features are only the MVP's. The agent names the later need that decides a choice, and any likely one that would force a replacement. If a simpler choice would probably be outgrown, the user hears the trade-off and chooses. If they leave the choice to the agent, it takes the one it recommends for the long run, not the default. If the answer to topic 2 leaves out the long run, the agent asks about it once.
- **React with Vite fits an app that runs only in the browser,** such as one that people log in to. For public pages that must be found in search or load fast on the first visit, now or in the long run, the agent proposes a framework that renders on the server, such as Next.js or React Router.
- **The interview ends with a summary that the user confirms.** It lists everything that was chosen: what the app does, the MVP, what can wait and what the app may grow into, each part with its folder, language, framework and build tool, what it stores or connects to, and the names of the project and its repo. It marks each choice that the user didn't make themselves, whether a default or a recommendation, so that none goes unnoticed. The user can change anything, and then gets the corrected summary. Nothing goes on without a clear yes, also when the user pastes the summary of an earlier run.
- **Smaller tools aren't asked about,** such as the linter or the test runner. The plan proposes them with reasons, and the user changes them there.
- **Folders aren't asked about.** A part goes in `apps/<name>`, or `packages/<name>` for a library other parts use. This holds even for a single part, so adding a second never moves the first.
- **Design details aren't asked about.** What's still unclear goes in the draft HLD's "Open questions".

**When adding a part,** the questions are only about it: what it does, how it connects to the other parts, what it stores or connects to, its stack, what it may grow into, and anything already decided. What the user typed after the command is only confirmed.

**The word "part"** is explained in one sentence the first time the interview uses it.

## Saved plan

`project-setup-plan.md`, in the project's root. It's written right after the user approves the plan. In a folder without git, `git init -b main` runs first. If the user chose an existing GitHub repo, the folder is connected to it before step 1. The file is kept out of git through `.git/info/exclude`, since a line in `.gitignore` would leave a trace of the skill.

It holds, in this order:

1. **The project:** what the app does, its parts, and the GitHub repo.
2. **Choices:** the reason for each part's stack, including the long-run needs; the tool for each need with its reason; and the needs that don't apply, with why. Then, for each part, every rule of its rule files that's left out, with the reason, and where the rules for server data go, which rules get an automatic check, and which stay in the guide only because the linter can't check them (see "A part's rule files").
3. **Files:** copied, written or changed. Each file that already exists is marked kept, extended, moved, replaced or deleted. Replaced is for an older version of a process script. Deleted is for an agent's rules for one editor, such as `.cursorrules`, in a new project, once the ones worth keeping are in `AGENTS.md`. If such a file couldn't be restored from git after the setup, the plan says so and offers a copy outside the project. A local commit that was never pushed isn't enough when GitHub's `main` already has commits, because the setup's PR is squashed. The user approves each one.
4. **GitHub settings** and the first tasks.
5. **Steps:** the checklist below, each with its "Done when" line.
6. **To clean up:** anything temporary, noted before it's created and removed from the list once it's gone.

**Steps for a new project:**

| Step | Done when |
|---|---|
| 1. Copy the process files, create each part's folder with its agent guide and architecture page, and write the settings file and the CI workflow | No gap is left, and `scripts/check-process.sh` passes |
| 2. Set up each part's tools, its two commands and a first source file with a test | Each part's `check-all.sh` passes, and so does `scripts/check-process.sh` |
| 3. Turn on the hooks | Git uses `.githooks/` |
| 4. Show that each check and hook fails when it should | Each introduced mistake was caught, then removed |
| 5. Create the GitHub repo if there's none, and push the setup | CI passes on `main` |
| 6. Turn on the rules for `main` | GitHub lists them as active |
| 7. Open the throwaway PR | GitHub blocked its merge, and the PR and its branch are gone |
| 8. Open the first real PR, with the draft HLD and task files | The PR is open for the user to review, and the first task that `task-index.mjs` lists is a step of the MVP |

The workflow is written in step 1, because the agent guide mentions it and each part needs a job in it. Its jobs only call the parts' commands, so it doesn't need them to exist yet. A missing workflow therefore always fails the CI job check.

Step 4 starts by committing the setup. `try-mistakes.mjs` then makes the mistakes in a temporary copy of the project, so none of them can end up in it, and deletes the copy. The copy's `origin` is a local repo that stands in for GitHub, since the push hook's task check needs an `origin/main` to compare with. Making each mistake by hand took the agent many turns.

- **The script knows the mistakes** for the TypeScript preset, the process checks and the hooks. The preset's are in `preset-mistakes.mjs`. The agent names the parts that have a preset, as for `copy-files.mjs`: guessing it from the files could hide a tool that's missing.
- **For any other tool, the agent chooses the mistake** and gives it to the script in a temporary JSON file, with the text that shows that the right tool found it.
- **It succeeds only if every mistake was caught for the right reason.** It first runs everything without a mistake, and stops if something fails. A missing mistake, a check that the project lacks, a part that `--only` leaves out and a command that couldn't run are each reported. It can't tell which tools an unknown command runs, so it prints those commands next to the mistakes that the agent gave, for the agent to compare.

If `main` already has commits, step 5 goes through a branch and a PR, which the user merges before step 6.

**Steps for a new part,** all on one branch: start the branch and fill the gaps, create the part, add its CI job, show that each check and hook fails when it should, open the PR, and check the rules for `main`. If `main` has no rules, or its rules require other checks, such as one per part, they're created or changed once the PR is open, with the user's OK. The skill first says that other open PRs will be blocked until this one is merged and they're updated from `main`. One more step then shows, with a throwaway PR from the same branch, that GitHub blocks a merge. The plan has this step only if it changes the rules. If they turn out to need a change only after the plan was approved, the step is added with the user's OK to that change.

**Continuing:** the skill first clears "To clean up", then checks the "Done when" line of every ticked step. If one no longer holds, it unticks the step, tells the user, and redoes it. If the user wants something different from the plan, the skill changes the plan and asks for approval before going on.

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

What's the same everywhere stays in the scripts, such as the task categories, and the paths that shipped files name on purpose although they don't exist. A part's two commands count as existing in the doc path check, since a new part's guide names them before they're written.

`scripts/process-settings.mjs` reads and checks the file for all the other scripts. It stops with a message that names the entry when the file is missing or isn't valid JSON, a key is unknown, a folder or a file doesn't exist, a name or folder is used twice, a reason is missing, `bugTaskNumber` isn't 0 or a higher whole number, or a part has a reserved name (`process`, `process-checks`, `secret-scan`, `all-checks-passed`). Part names are lowercase words joined by hyphens.

## The opening lines of a design

Every HLD and LLD in `documentation/techDesign/` opens with three lines after its title, on lines 3, 5 and 7. A new one says `Status: draft` and `Decision records: open`. For example, after the user approved it:

```
Tracked in: § 4, § 5

Status: approved

Decision records: 0016, 0017
```

**"Decision records"** lists the records of the decisions in this design that a later feature has to follow, including any written before the design, such as during the setup. It takes one of three forms:

| Form | Meaning |
|---|---|
| `Decision records: 0016, 0017` | The numbers alone, since a record keeps its number when it moves to another folder. Where the design describes the decision, it links to the record |
| `Decision records: none — <reason>` | Nothing here reaches beyond this design. The reason is required, and a hyphen works too, as in `Tasks: none — <reason>` |
| `Decision records: open` | Not settled yet, as in the templates. Only a draft can say this |

- **`check-design-docs.mjs` checks the line only in an approved design.** It fails if the line is missing, is `open`, has another form, or names a record that doesn't exist. The message gives both valid forms and names the agent guide's section. In a draft it ignores the line, so drafts from before the line still pass.
- **Records are looked up in every decisions folder,** with the reader that the decision record scripts share. One number sequence covers `documentation/decisions/` and the parts' folders, so a number names one record. A replaced record still exists, so an old design that names it passes.
- **The agent guide's test:** in a design, a decision gets a record if a later feature would have to follow it, and otherwise stays in the design. For a decision made outside a design, the test is whether there was a real alternative that someone could undo at a real cost without knowing the reason. The guide stays within its budget of 1,500 words.
- **The approval:** when the agent asks the user to approve a design, its message lists the decisions that would get a record, in words, or says "none" with the reason. After the approval, it writes the records, then fills in the line and sets the status, all in the same commit. Until then nothing is recorded, because the decisions are still being discussed.
- **The setup's draft HLD** says `open`. An item in the MVP's first task settles the line, along with the HLD's open questions and its approval.
- **In the step that shows each check failing,** the design with a mistake is an approved one without the line, so the check must report that too.

## Commands and git hooks

**Each part has two scripts,** which work from any folder:

| Script | What it runs |
|---|---|
| `check-fast.sh` | Formatting, linting and type checks |
| `check-all.sh` | `check-fast.sh`, then the tests and the build |

**The project has three of its own:**

| Script | What it does |
|---|---|
| `scripts/check-process.sh` | Checks tasks, decision records, design docs, doc paths and CI jobs. The commit hook and CI both call it |
| `scripts/scan-for-secrets.sh` | Runs Gitleaks on the staged changes (`--staged`) or on the history of the current commit (`--history`). The commit hook and CI both call it |
| `scripts/setup.sh` | Run once in each new clone. Checks git (2.41 or later), Node and Gitleaks, then runs `git config core.hooksPath .githooks`. It lists everything missing at once, including hooks that git would silently skip. If another hooks folder is set, or `.git/hooks` holds hooks that git runs, it stops and says so, since turning ours on would silently turn those off |

**The hooks,** in `.githooks/`:

| Hook | What it checks |
|---|---|
| `pre-commit` | Secrets in the staged changes, with `scan-for-secrets.sh`. Without Gitleaks, it blocks the commit and says how to install it. A false alarm that the user confirmed is marked with a `gitleaks:allow` comment on its line. Then `check-process.sh`, and `check-fast.sh` for each part with staged files |
| `pre-push` | For each branch being pushed: it isn't `main`, its name is `<type>/<short-description>`, and its commits change a task file or have a line `Tasks: none — <reason>`. The reason is required, and an unedited move into `tasks/done/` doesn't count |

- **Git tells `pre-push` exactly what's being pushed,** so it checks the right branch. The original hooks could only guess it from the current one. Tags and deleted branches are ignored. Without an `origin/main` to compare with, the task check is skipped.
- **The secret scan stops when git fails, turns off git's colors, and reads every file as text.** Otherwise Gitleaks can miss a change and still report success: with a damaged repo, with colored output, or with a file that git takes for binary because of `.gitattributes` or a NUL byte. For staged changes, reading everything as text needs Git 2.41 or later.
- **A finding that the user settled** goes in `.gitleaksignore` without its commit, as `<file>:<rule>:<line>`, because a squash merge gives the change a new commit.
- **The fast checks read the working folder,** not only what's staged, so an unfinished change left out of a commit can block it.
- **A change to a shared library runs only its own fast checks** at commit. CI finds what it breaks in other parts.
- **The setup's push to an empty `main`** uses `--no-verify`, and so does the push of any fix its first CI run needs. This ends when the rules on `main` are turned on. The only other exception is the throwaway PR, whose mistakes the hooks would stop.
- **Branch names and task updates are checked only by the hook.** They keep things tidy but don't protect the code.

**Three reminders stay in Claude Code,** and block nothing. They use Node, so projects don't need `jq`.

- **`.claude/hooks/remind-at-commit.mjs`** reminds the agent about task files and feedback when it commits.
- **`.claude/hooks/notice-git-hooks-are-off.mjs`** runs when a session starts. If git doesn't use `.githooks/`, as in a new clone, it tells the agent to run `scripts/setup.sh` before the first commit, and to tell the user if the script refuses. Claude Code runs it only in a session that starts in the project's top folder.
- **`.claude/skills/harness-review/is-review-due.mjs`** runs when a session starts too, and tells the user when a harness review is due.

### When a harness review is due

`is-review-due.mjs` is the only place that decides this. It's next to `context-size.md`, the file it reads, and never asks GitHub. `/finish-pr` runs it after cleaning up a merged PR, and after updating `main` when it's typed there without a number. The settings file runs it with `--session-start` when a session starts, is resumed or is cleared, but not when a long conversation is summarized.

| Result | `/finish-pr` | Start of a session |
|---|---|---|
| **Due** | The script prints one line with the reason, which ends the report | The user sees the same line, with the command to type |
| **Not due** | Nothing is printed, and the report doesn't mention it | Nothing |
| **The review's PR isn't on `origin/main`** | The script fails and names the PR. The skill asks GitHub for its state: if it's open, the review is in progress and the report doesn't mention it. Otherwise, the report says that the row can't be used | Nothing |
| **Can't tell** | The script fails with the reason, which goes in the report | Nothing |

- **The last review** is the last row of `context-size.md` whose "After" is `baseline` or `review PR #N`. The file is read from the working folder, so an old branch can still show an older review.
- **Due** means that 10 or more PRs were merged since then, or that a month has passed since the row's date. A month ends on the same day of the next month, or on the first day of the month after if there's no such day: 31 January gives 1 March.
- **A merged PR** is a commit on `origin/main` whose subject ends in `(#N)` or starts with `Merge pull request #N`. Only the first parent of each merge is followed, so the commits inside a merged branch aren't counted. Direct pushes don't count.
- **The count starts** after the commit of the review's PR. For `baseline`, it covers the commits dated after the row's date, so PRs merged on the day of the setup don't count.
- **It can't tell** when there's no usable row, no `origin/main`, or only part of the history, as in a shallow clone.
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

The text is in `skill/part-files/`. It isn't in `project-files/`, because everything there goes in the project's root, and is reported as missing where it isn't copied. The agent copies each file into the part with `cp`, under its real name, then adapts it.

| File | Which parts | What its rules say | Words |
|---|---|---|---|
| `AGENTS.md` | Every part | Its commands, and what to read before which change. Fix what lint reports instead of turning the rule off. Business logic goes in the logic folder, which imports nothing that displays, stores or sends data. With a display: one component at a time, each approved | 110, or 180 with a display |
| `guidelines/CONVENTIONS.md` | Every part | Which layer owns which logic. A shared type is declared once, and nothing is re-exported. Where tests go | 210 |
| `guidelines/COMPONENTS.md` | A part with a display | Kinds of component, props and state, when to extract one, folders, styles and design tokens, accessibility, tests, approving a component, code splitting, server data | 900, or 1,030 with server data |

**A part has a display** when people see an interface that it draws: a web page, a mobile or desktop app, or a library of components for one. A command line tool that prints text has none. Each new part gets its own files, also when another part has them.

**Adapting them:**

- HTML comments mark what to adapt, and which rules are only for some parts. The agent deletes them, so `grep '<!--'` shows whether anything is left.
- The rules stay, in the technology's own terms: its words for props and callbacks, its file names, and its usual folders where they differ.
- **A rule is left out for one of three reasons:** the technology has nothing that it applies to, the plan decided otherwise, or it's about server data that the MVP doesn't use. The size of the project isn't one. The agent then goes through the skill's text again, rule by rule: each is in the part's file or in the plan's list.
- An app that isn't built with web technology gets its platform's touch size instead of 44px, and its platform's way to share colors and sizes as design tokens.
- **A folder or file that doesn't exist yet is written without backticks, or in a code block.** Otherwise the doc path check fails. The skill's text follows this, its comments say so, and so does the step that adapts it. The checks and the text use the same folder names.

**Automatic checks, for every part on any stack:** for each rule in the three files, the agent adds a check if the part's own linter can do it without another dependency. The presets bring theirs (see "TypeScript preset"). For a Python API, for example, that means looking in its linter's documentation for a rule about which module may import which. Each check is shown to fail, like any other, and its rule stays in the guide as one line that says it's checked. The plan names the rules that get a check, and those that stay in the guide only because the linter can't check them.

**Each rule has one home,** and the other files point to it. `AGENTS.md` has what matters to any change, `CONVENTIONS.md` what holds for any code, and `COMPONENTS.md` what's only about the display.

**Server data that the MVP doesn't use:** the first item of the task that introduces it is to add the section to the part's `COMPONENTS.md`, with its adapted rules written out as a list under that item. If no task introduces it, the plan says that the rules are left out.

**The main screen size** is the narrow one, unless the user decided otherwise: base styles are for it, and other sizes add to them. If the setup or a later design decides on another one, such as desktop first, every later feature has to follow that. So the decision gets a record, the design's "Decision records" line names it, and the same PR changes the rule in `COMPONENTS.md`. The record holds the reason, and the guideline only the rule.

## TypeScript preset

The principle is in decision record 0001: prefer stable, mature tools.

| Need | Tool |
|---|---|
| Formatting | Prettier with its defaults |
| Linting | ESLint with `typescript-eslint`'s type-aware recommended rules. Any warning fails. Checks of what the logic folder imports, and that nothing is re-exported, except in a library's public entry file. React web parts add the rules of React Hooks and React Refresh, checks of the component rules, and Stylelint, which passes when there's no CSS |
| Type checks | TypeScript with one shared strict configuration, which also covers the tests |
| Tests | Vitest. React web parts add Testing Library and jsdom |
| Build | Vite for a React web part. A server or library runs from source with `tsx`, as in the original project, so the plan lists its build as not needed yet |
| Pinned versions | One `package-lock.json`, installed with `npm ci`. `.nvmrc` and `engine-strict` fix the Node version |
| Running locally | `npm run dev` in each part that runs |

**React with Vite is the only preset for a web part so far.** For another framework, the agent copies only the shared files, and writes the part's own configuration from the framework's current documentation, with the same checks of the rule files where its linter can do them without another dependency. The part has the same two commands, and every check is shown to fail, as for any other stack. When a framework is used often enough, it gets a preset: a new folder in `skill/typescript/`, which the copy script finds by itself, and a part in the sample project.

**Files:**

In `skill/typescript/`: `root/`, one complete folder for each kind of part (`react-vite/`, `server/`, `library/`), and `ci-job.yml`, the job that the agent adds to the workflow for each part.

- **Root:** `package.json` with workspaces, `.npmrc`, `tsconfig.base.json`, `eslint.config.base.js`, `eslint.rule-files.js`, `.prettierrc.yaml` and `.prettierignore`.
- **Each part:** `package.json`, `tsconfig.json`, `eslint.config.js`, `check-fast.sh`, `check-all.sh`, and one small source file with a test, so that every check has something to check. A React web part also has a Vite configuration, with a `tsconfig` of its own: it runs in Node, and its types would otherwise let browser code use Node's features. Servers and libraries use Vitest's defaults. A library's code is checked without the types of Node or the browser, so a feature that only one of them has fails the type check. So does one that both have, such as `console` or `fetch`, because TypeScript has no set of types with only those: the library declares what it needs. A library used only by parts that run in Node adds Node's types with one line, and one used only in browsers adds the browser's. Leaving them out is the default because forgetting to add them fails visibly, while forgetting to remove them doesn't. The library's tests have a `tsconfig` of their own with Node's types: checked together, a test that loads them would make them valid in the library's code too.

Prettier runs on each part's folder with one shared configuration. `.prettierrc.yaml` has no options on purpose: it tells editors that the project uses Prettier, and stops Prettier from using a config in a folder above. It's YAML because Prettier doesn't accept a comment in a `.json` config. It's started from the root, because it reads `.prettierignore` only from the folder it runs in. The copied process files are ignored: they must stay identical in every project. So is all Markdown, since the process checks read it as text. The configuration files in the root are formatted by `npm run format`, but no check covers them.

**Tested versions:** Node 26 (the newest long-term version), TypeScript 6.0, ESLint 10, `typescript-eslint` 8, Prettier 3, Vitest 5, Vite 8, Stylelint 18, React 19. The preset's `package.json` files hold the exact versions that passed. Setup takes newer minor and patch versions of them, but never a new major version. TypeScript stays on 6.0, because `typescript-eslint` supports only versions below 6.1.

**The checks of the rule files** need no package beyond the preset's tools. They're in `eslint.rule-files.js`, apart from `eslint.config.base.js`, and hold only for a part whose own `eslint.config.js` uses them. So a new part in a project with an earlier version of the preset gets them without a change to the shared base or to the existing parts: the copy command adds the missing file.

**Where an import leads is checked by a small rule of our own,** in that file. ESLint's `no-restricted-imports` doesn't see `import()`, which the guide recommends for heavy features, and compares only the text of a path, so it can't tell whether `../../total.ts` is still inside the logic folder. The rule works out the path, at any depth. It can't check a name that's put together while the code runs, or a path that starts with an alias, which the preset doesn't have.

For every TypeScript part:

- **The logic folder,** `src/logic/`, can't import Node's own modules or anything outside the folder, and can't use Node's `process`, the network, or the browser's page and storage, also not through `globalThis`. The globals are a list, so a rare one can be missing. Types can be imported from anywhere with `import type`, which is removed before the code runs. `import { type A }` is reported, because it still runs the file. Tests are left out.
- **Packages that display, store or send data** can't be recognized, so each part names its own in `eslint.config.js`. React's part names React. The agent adds the ones it chose, such as a database client, and the part's `AGENTS.md` says to add later ones in the same change as the package.
- **Re-exports** are blocked by `no-restricted-syntax`. So is a separate export list, since a re-export can hide in one.

A server and a library need nothing more. A library made only of calculations doesn't need the folder: its type check already rejects the features of Node and the browser in all its code. In any part, a folder that doesn't exist yet has nothing to check, so a new part passes. Logic written outside the folder isn't caught.

For a React web part too:

- **Which component folder may import which:** `components/` can't import from `entities/` or `features/`, `entities/` can't import from `features/`, and one feature can't import from another.
- **`no-restricted-syntax`:** a `style` prop can't hold a fixed value, such as `4`, `-4` or `"4px"`. A calculated one is allowed, also when the calculation has a fixed value in it. Only an object written in the prop itself is checked.
- **Stylelint's rules against raw colors,** and against using the raw layer of the tokens, apply everywhere except `src/styles/tokens.css`. The preset starts that file with the three layers, for the few values that the page and its heading use.

The sample project shows that each one catches a mistake.

**Not covered:** accessibility linting. `eslint-plugin-jsx-a11y` was last released in October 2024 and doesn't declare support for ESLint 10. The plan of a project with a web part lists this as an unmet need.

**Left in the original project:** its own lint rules, Storybook, its design tokens, the coverage thresholds, and everything about its database.

## Every file, by group

Paths on the left are in `starting-files/`.

### Copied as they are

| From | To | What changes before it ships |
|---|---|---|
| `scripts/tasks/*` | the same | The bug number comes from the settings file, where today it's always 10, and is refused for any other task. Support for the old `TASKS-DONE.md` archive and its `Type:` lines is removed. `p3` tasks are offered only when no `p1` or `p2` is ready in any category. A task's blockers get its priority or a higher one, which the agent sets when it creates the task or changes its priority |
| `scripts/next-number.sh` and its test | the same | Reads the bug number from the settings file, and skips it for other tasks |
| `scripts/decisions/*` | the same | Reads parts from the settings file. The line about older decisions is removed |
| `scripts/check-doc-paths.mjs` and its test | the same | Reads its folders and exceptions from the settings file. Checks `.githooks/` for section pointers |
| `scripts/check-design-docs.mjs` and its test | the same | A project with no design docs yet passes; today the script crashes. Checks the "Decision records" line of approved designs |
| `dot-claude/hooks/check-tasks.sh`, `check-branch-name.sh` | `.githooks/pre-push` | Merged, and read what's pushed from git |
| `dot-claude/hooks/check-web-lint.sh`, `check-api-typecheck.sh` | `.githooks/pre-commit` | Replaced by the parts' `check-fast.sh` |
| `dot-claude/hooks/remind-at-commit.sh`, `lib/runs-git.sh` | `.claude/hooks/remind-at-commit.mjs` | Merged and rewritten in Node |
| `dot-claude/settings.json` | the same | Only the reminders are left |
| `documentation/templates/*` | the same | The decision record template refers to the settings file instead of naming parts. The LLD template's sections no longer assume a web app with a database. Both design templates have the "Decision records" line |
| New | `scripts/process-settings.mjs`, `check-ci-jobs.mjs`, `check-process.sh`, `list-changed-parts.mjs`, `setup.sh`, `scan-for-secrets.sh`, `install-gitleaks-for-ci.sh` | The `.mjs` scripts and `setup.sh` have tests. The sample project tests the scan |
| New | `.claude/hooks/notice-git-hooks-are-off.mjs` | Tells the agent when git's hooks are off. Has a test |
| New | `.claude/skills/harness-review/is-review-due.mjs` | Decides whether a harness review is due, for `/finish-pr` and the reminder. Has a test |
| New | `scripts/require-node-version.mjs` | Imported by every script. Stops with a clear message when Node doesn't support `import.meta.main`, where today some scripts do nothing and report success |

**Process decision records.** They're copied to `documentation/decisions/`, dated when the project is set up. Each is short, and gives reasons that hold in any project. Their numbers aren't preset: they take the next available ones, in this order, after any records the project already has. Shipped files therefore refer to a record by its title, never by its number:

- Each decision has its own file, with the part it binds
- Every change goes through a PR, which the user merges
- Work starts only after approval, and a commit's approval also covers the push after a clean review
- Tasks are Markdown files in the repo, one per task
- Every PR leaves the repo consistent, or the gap tracked
- HLD, then LLD, then code
- CI decides what can be merged, through one final job
- Git hooks live in a committed folder
- Rules loaded in every session stay few and short
- Feedback becomes a principle and a guard
- The agent setup is reviewed regularly
- CI uses only GitHub's own actions
- Prefer stable, mature tools

The rest of `documentation/PROCESS.md` isn't shipped: it's history, or it's about the original application. Smaller reasons that still matter move next to the rule they explain.

### Copied, with gaps to fill

| From | To | Gaps and changes |
|---|---|---|
| `root-AGENTS.md` | `AGENTS.md` | The parts table, commands and project name. The naming rule about the original product is removed. The rules about decision records cover the ones that a design needs |
| `root-CLAUDE.md` | `CLAUDE.md` | The parts' guides. The line about hooks refers to `.githooks/` |
| `tasks/README.md` | the same | The bug number. Nothing about the original archive. A rule for turning a list of ideas into tasks |
| `guidelines/NAMING.md` | the same | General examples |
| `guidelines/FINISHING_A_BRANCH.md` | the same | How to try the app, written for the project. Runs `check-all.sh` for the changed parts before the push. Tells the user to type `/finish-pr` after the merge |
| `dot-github/pull_request_template.md` | the same | None beyond wording |
| `dot-github/workflows/pr-checks.yml` | the same | One job per part, written for its stack. The other jobs are copied, and so is the trigger |
| `dot-claude/skills/finish-pr/` | the same | The step about required checks is removed, since the final job replaces it. `is-review-due.mjs` decides whether a harness review is due |
| `dot-claude/skills/learn-from-feedback/` | the same | The list of checks and guides. Asks whether an improvement would help any project, and opens an issue in the skill's repo if the user agrees |
| `dot-claude/skills/harness-review/` | the same | The list of files. Compares the process files with the skill's current ones, if the skill is installed. `context-size.md` starts with one baseline row |
| New | Each part's `AGENTS.md`, `guidelines/CONVENTIONS.md` and, with a display, `guidelines/COMPONENTS.md` | Adapted to the part's technology, instead of gaps: see "A part's rule files" |

### Written for each project

- `scripts/process-settings.json`, `README.md` if there's none, and `documentation/ARCHITECTURE.md` once several parts share something.
- `.nvmrc` and `.gitignore`, whatever the stack. An existing `.gitignore` is extended.
- `.gitleaksignore`, only if old commits have findings the user settled.
- **Each part:** a `CLAUDE.md` that imports its `AGENTS.md`; `ARCHITECTURE.md` from its template; the first record in `decisions/`, on the choice of stack; its two commands; its tool configuration; and its CI job.
- **In the first real PR:** `documentation/techDesign/mvp/hld.md` and the task files.

### Used only by the skill

`SKILL.md`, `steps/`, `scripts/` (`check-for-update.sh`, `check-prerequisites.sh`, `look-at-folder.mjs`, `check-task-files.mjs`, `copy-files.mjs`, `try-mistakes.mjs`, `preset-mistakes.mjs`, `wait-for-ci.mjs`, `check-main-rules.mjs`, `run-gh.mjs`), the list of needs in `needs.md`, and `typescript/`, whose files are copied only for TypeScript parts.

### Not shipped

`documentation/PROCESS.md`, the rows of `context-size.md`, and the parts of `typescript/` listed above as left in the original project.

## Tests

**This repo's CI** gets three jobs, all in the `needs` of its own `all-checks-passed`:

| Job | What it checks |
|---|---|
| `script-tests` | The tests of every script, copied or not |
| `sample-project` | Copies the files into an empty folder with example settings and a TypeScript part of each kind, and installs the newest versions that the preset allows, as a real setup does. Then runs `setup.sh`, `check-process.sh` and, with `try-mistakes.mjs`, each `check-all.sh`, every mistake that the script knows and the hooks. It also tries what a real setup doesn't need, such as settings that hide a key from the secret scan. The fake key is generated during the test, so it's never in this repo |
| `leftovers` | Fails if a shipped file holds a name from the original project or one of its part folders, or a task number (`§` and a digit). Test files may use task numbers, since they test them |

**CI can't test** the interview, the plan or what the agent writes. The throwaway projects do.

## Build order

Each row is one PR with its own issue, opened after this LLD is approved.

| # | PR | Tested by |
|---|---|---|
| 1 | The copied scripts, the settings file, and the `script-tests` and `leftovers` jobs | Their tests |
| 2 | `copy-files.mjs`, the guides, templates, decision records and copied skills, and the `sample-project` job without a part | The process checks pass in the sample |
| 3 | The git hooks, `setup.sh` and the reminder | The sample's hooks block what they should |
| 4 | The CI workflow and `check-ci-jobs.mjs` | Its tests, and the sample |
| 5 | The TypeScript preset | The sample gets a part of each kind |
| 6 | `SKILL.md` and its steps up to the saved plan: version, prerequisites, folder and GitHub repo, interview, secrets in old commits, plan | A throwaway folder |
| 7 | Carrying out the plan: parts, GitHub, rules and throwaway PR | The first throwaway project |
| 8 | The fit check and adding a part | A part added to a throwaway project |

The two full throwaway projects from the HLD's "Verified by" follow, with the user's OK before anything is created on GitHub.

**Issues to open as well:** support private repos, move the preset to TypeScript 7 once `typescript-eslint` supports it, reconsider Gitleaks' successor Betterleaks, and add accessibility linting.

## Verified by

- The three CI jobs pass, and each was shown to fail with a deliberate mistake.
- Everything in the HLD's "Verified by".
- In a throwaway project with React and one with another framework, each rule of the skill's text is in the part's files or in the plan's list of rules left out, and no comment is left.
- In both, an agent that's asked for two components shows the first in the running app and waits before starting the second.
- A setup continued after stopping in the middle of steps 2, 4 and 7 of the saved plan cleans up what's temporary and finishes.
- With an older version installed, the skill offers the update. With no network, it goes on.
- In a throwaway project, the MVP's HLD is taken to its approval, with a decision that reaches beyond the MVP. The agent proposes its record without being asked, and the approved HLD names it.
- A part is added to a project whose approved design lacks the "Decision records" line, once with a check that the plan replaces and once with one that the project keeps. The fit check lists the design, and the plan gives its line.
- A private repo, a repo whose default branch isn't `main`, a new project in a repo where the user isn't an admin, and a project that uses Husky each stop the skill with an explanation and no changes.
- In a project where a harness review is due, a new session shows the reminder once, and the agent does the task it was given.
- An empty folder with an existing GitHub repo is cloned only after the user's OK, and a project without one gets a new repo.
