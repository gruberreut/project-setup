# {{RECORD_NUMBER}}. Rules loaded in every session stay few and short

Status: Accepted

Date: {{SETUP_DATE}}

Affects: process

Enforced by: nothing; `/harness-review` measures them

**Summary:** A rule in `AGENTS.md` or `CLAUDE.md` is deleted, checked automatically or loaded on demand before it's kept, and what stays is one short bullet.

## Context

The root `AGENTS.md` and `CLAUDE.md` load in every session. Each word costs context every time, and a long list hides the rules that matter.

## Decision

- Before a rule is added or kept there, try in order: deleting it, an automatic check, a file loaded only when needed.
- What stays is one rule per bullet, without reasons. The reasons are in decision records.
- `AGENTS.md` holds the rules for any agent tool. `CLAUDE.md` imports it, and adds only what's specific to Claude Code.
- Both together have a budget of 1,500 words.

## Consequences

- Agents follow the remaining rules better, and each session starts with more room for the work.
- An agent has to open another file for details, and may not do it. A check should back up a rule that matters.

## Alternatives rejected

- **Keeping the reasons next to the rules:** they're needed only when a rule changes.
- **The rules in `CLAUDE.md` only:** other agent tools wouldn't see them.
