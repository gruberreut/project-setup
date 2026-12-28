# {{RECORD_NUMBER}}. Every PR leaves the repo consistent, or the gap tracked

Status: Accepted

Date: {{SETUP_DATE}}

Affects: process

Enforced by: nothing

**Summary:** A PR may leave docs, tasks and code disagreeing only when a task item records closing that gap.

## Context

Docs, tasks and code describe the same project, and drift apart when a change updates only one of them. A gap nobody wrote down is found only by whoever trips over it.

## Decision

A PR updates the task files and docs so that they describe the repo as it will be once the PR merges. It may leave an inconsistency only when a task item records closing it, and it adds that item if there's none.

## Consequences

- `main` is always either consistent, or clear about where it isn't.
- Each PR takes a little longer.

## Alternatives rejected

- **Fixing every inconsistency in the same PR:** designs are written before the code they describe, so design and code would have to share a PR.
- **Noting gaps only in the PR description:** nobody reads it when choosing work, so the gap is lost after the merge.
