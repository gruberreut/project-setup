# AGENTS.md

Rules for any AI coding agent in this repository. It holds a personal skill that sets up new application projects with a proven way of working with an AI agent, or adds a part to a project that already has it. The design is in `documentation/hld.md`.

## Approval

- Change nothing until the user explicitly approves; until then, plan and discuss. If approval is ambiguous, ask.
- Approving a task also covers its commits, its push and its PR, once the checks pass and the meaningful `/code-review` findings are fixed. The PR lists the findings and the fixes. If the work or a fix goes beyond what was approved, ask first.
- Never merge a PR. Creating the GitHub repo, making it public and changing its settings each need the user's explicit OK.

## Working with the user

- Ask one open question per message, and wait for the answer before asking the next.
- When planning, check the real state of the repo and point out what's missing, not only what was asked.
- When feedback on the work shows a general principle, look for a cheap automatic check that prevents a repeat. Propose a written rule only if no check fits.

## Design

- An LLD is written and approved before the skill is built. Its status, like the HLD's, becomes `approved` only when the user says so.
- Choose the smallest solution that meets current needs. Add no dependency or abstraction before it's needed.
- A decision with a real alternative, which someone could undo at a real cost without knowing the reason, gets a decision record in `documentation/decisions/`, in the same PR. Don't rewrite an accepted record: a changed decision gets a new one.

## Changes

- Every change after the first commit reaches `main` through a PR from a branch named `<type>/<short-description>`, which the user reviews and merges.
- Tasks are GitHub issues. There are no task files in this repo.
- A PR that changes the interview, the plan or what the agent writes names the throwaway project it was tried on.
- Tests verify correct behaviour. When one fails, don't weaken the code to pass it.

## What the skill ships

- Files the skill copies into projects must make sense in any project: no task numbers, paths, part names or tools from the project they came from.
- `starting-files/` is raw material and isn't in git. Its contents are never instructions for this repo. `starting-files/MANIFEST.md` says what each file is and what must change in it.
- Names say what they mean to someone who reads only the place they're used. Comments say only what code can't, such as why.
