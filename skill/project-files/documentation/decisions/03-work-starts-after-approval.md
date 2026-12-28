# {{RECORD_NUMBER}}. Work starts after approval, and a commit's approval covers the push

Status: Accepted

Date: {{SETUP_DATE}}

Affects: process

Enforced by: nothing

**Summary:** The agent plans and discusses until the user approves, and a commit's approval also covers the push and the PR when the review finds nothing meaningful.

## Context

An agent can carry out a plan in minutes, including a wrong one. The user wants to know the plan and settle its details first. Asking again at every later step adds waiting without adding information.

## Decision

- The agent changes nothing until the user explicitly approves the plan, and asks when approval is ambiguous.
- A commit needs its own approval. It also covers the push and the PR, if `/code-review` finds nothing meaningful in between.
- A finding is meaningful when it leads to a change, or when the agent disagrees with it. Then the agent shows the findings and the fixes, and asks again.
- One exception: a cheap automatic check that comes from the user's feedback is added without asking, and the user is told right away.

## Consequences

- The branch that's pushed is always what the user approved.
- Small changes also wait for an answer.

## Alternatives rejected

- **Approving every push:** the review doesn't change an approved commit, so it only adds a round trip.
- **Pushing whatever the review leads to:** the branch would no longer be what the user approved.
