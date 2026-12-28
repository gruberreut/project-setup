# {{RECORD_NUMBER}}. The agent setup is reviewed regularly

Status: Accepted

Date: {{SETUP_DATE}}

Affects: process

Enforced by: nothing; `/finish-pr` says when a review is due

**Summary:** `/harness-review` runs monthly or after 10 merged PRs, and recommends which rules and checks to remove, shorten or automate.

## Context

Every mistake adds a rule or a check, and nothing removes them. Outdated and duplicate rules cost context and mislead the agent.

## Decision

- A review is due a month after the last one, or after 10 merged PRs. `/finish-pr` says so after a merge.
- `/harness-review` only recommends. The user decides on each item, and the accepted ones go through a normal PR.
- It measures the rules loaded in every session, so its effect can be seen.

## Consequences

- The agent setup shrinks as well as grows.
- A review takes time from other work.

## Alternatives rejected

- **Reviewing only when a problem shows:** outdated rules mislead the agent before anyone notices.
- **An automatic limit on the word count:** it would check size, but not whether a rule is outdated or repeated.
- **Letting the agent apply its own recommendations:** every rule change is the user's decision.
