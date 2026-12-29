# {{RECORD_NUMBER}}. Git hooks live in a committed folder

Status: Accepted

Date: {{SETUP_DATE}}

Affects: process

Enforced by: nothing; `scripts/setup.sh` turns the hooks on

**Summary:** The checks before a commit and a push are git's own hooks in `.githooks/`, turned on in each clone by `scripts/setup.sh`.

## Context

Mistakes are cheapest to fix before they're committed, and a secret must never reach GitHub. Git doesn't turn on a project's hooks when it's cloned.

## Decision

- The hooks are files in `.githooks/`, and `scripts/setup.sh` points git to that folder once per clone.
- Before a commit: secrets, the process checks, and the fast checks of each changed part. Without the secret scanner, the commit is blocked, because a skipped check would look the same as one that found nothing.
- Before a push: no push to `main`, the branch's name, and an updated task file.
- A reminder that blocks nothing stays in the agent's own tool.

## Consequences

- The hooks cover commits made by hand and by any agent tool.
- A hook can be skipped or never turned on, so GitHub has to check again whatever must not reach `main`.
- Only one hooks folder works at a time, so another tool that manages hooks can't be used next to this one.

## Alternatives rejected

- **Hooks in the agent's tool:** they cover only commits made through it.
- **Husky:** it ties the project to npm.
- **Lefthook or pre-commit:** they fit any stack, but add a tool for something git already does.
