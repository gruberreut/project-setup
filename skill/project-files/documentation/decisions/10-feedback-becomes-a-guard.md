# {{RECORD_NUMBER}}. Feedback becomes a principle and a guard

Status: Accepted

Date: {{SETUP_DATE}}

Affects: process

Enforced by: nothing; the commit and PR steps prompt for it

**Summary:** After each piece of feedback, the agent states the principle behind it and adds the cheapest guard against a repeat.

## Context

Fixing only what the user pointed out lets the same mistake return in another place, and the user has to find it again.

## Decision

- For each piece of feedback, the agent states the principle, checks whether a rule or check already covers it, and picks the cheapest guard: an automatic check, then a guide loaded on demand, then the always-loaded rules.
- A cheap automatic check is added right away. A costly check and every guide wait for the user's approval.
- The PR says what each correction led to.

The steps are in `.claude/skills/learn-from-feedback/SKILL.md`.

## Consequences

- The same mistake should reach the user only once.
- Checks and guides grow over time, so the agent setup needs a regular review.

## Alternatives rejected

- **Waiting until a mistake is repeated:** the first repeat would reach the user before there's a guard.
- **A separate log of feedback:** it would keep growing, and the PR descriptions already hold it.
