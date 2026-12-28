# {{RECORD_NUMBER}}. Prefer stable, mature tools

Status: Accepted

Date: {{SETUP_DATE}}

Affects: process

Enforced by: nothing

**Summary:** When several tools meet a need, choose the one that's proven and widely supported, and adopt newer ones once they've proven themselves.

## Context

Tools are chosen early and are costly to replace. Newer ones are often faster or simpler, but may be incomplete, change often, or not work with the other tools yet.

## Decision

- Choose the tool that's long in use, actively maintained, and works with the other tools in the project.
- Adopt a newer tool or major version once it meets the same test, not because it's newer.

This record is about the principle, so tools can change without replacing it. The choice for each part is in that part's own records.

## Consequences

- The project may stay one major version behind for a while.
- Someone has to notice when a newer tool is ready, so a task should track a known case.
- Reconsider a tool when it stops getting security fixes, or holds back another tool the project needs.

## Alternatives rejected

- **Always taking the newest tool or version:** the project would spend time on others' unfinished work.
- **Never changing a tool that works:** it would end up without security fixes.
