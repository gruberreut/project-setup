# {{RECORD_NUMBER}}. Tasks are Markdown files in the repo, one per task

Status: Accepted

Date: {{SETUP_DATE}}

Affects: process

Enforced by: `scripts/tasks/check-tasks-consistency.mjs`

**Summary:** Each task is one Markdown file in `tasks/`, with its priority, number and category in the file name.

## Context

Most of the work is done with an AI agent, which has to find the next task, read it and update it. A tracker outside the repo needs access and syncing, and its changes don't show in the PR.

## Decision

- One file per task, in its category's folder. The file name holds the priority, number, category and topic.
- Work is chosen in a fixed order: bugs, then the AI process, then technical work, then features. Bugs and process gaps affect everything built after them. Low-priority (`p3`) tasks of every category come last, or a postponed technical task would come before the feature the project needs next.
- `scripts/tasks/task-index.mjs` prints what's ready to start. A finished task moves to `tasks/done/`.
- Numbers are never reused, so code, docs and PRs can refer to them.

## Consequences

- The agent reads one short file per task, and a PR shows the task changes next to the code.
- People who don't use the repo can't easily follow or add tasks. Reconsider this with a team.

## Alternatives rejected

- **An issue tracker such as Jira:** made for coordinating people, which a solo project doesn't need, and the agent needs an integration to use it.
- **GitHub Issues:** close to the code, but task changes happen outside the PR.
- **One long task file:** the agent reads all of it to choose one task, and finishing a task means cutting text out of it.
- **A committed index of the tasks:** it would have to be kept in sync, which printing it on demand avoids.
