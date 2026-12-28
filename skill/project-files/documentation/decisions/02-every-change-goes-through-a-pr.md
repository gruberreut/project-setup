# {{RECORD_NUMBER}}. Every change goes through a PR

Status: Accepted

Date: {{SETUP_DATE}}

Affects: process

Enforced by: the rules on `main` in GitHub

**Summary:** Every change reaches `main` through a PR from a short-lived branch, which the user reviews and merges, even with one contributor.

## Context

Commits made straight on `main` leave no record of how a change was planned or reviewed, and one push can publish several unrelated changes.

## Decision

Every change reaches `main` through a GitHub PR from a short-lived branch, and becomes one commit there. The user reviews and merges it. The agent never merges. The only exception is the project's setup, before `main` was protected.

## Consequences

- The PR, filled in from `.github/pull_request_template.md`, links the plan, the change and the review.
- Each change takes more steps than a direct push, which is noticeable with one contributor.
- Nobody can bypass the rules, so a failing check gets fixed rather than skipped.

## Alternatives rejected

- **Pushing straight to `main`:** less work for a solo project, but it leaves no review record.
- **Letting the agent merge once the checks pass:** faster, but the checks can't tell whether the change is what the user wanted.
