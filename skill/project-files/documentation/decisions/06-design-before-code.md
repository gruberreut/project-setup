# {{RECORD_NUMBER}}. Design goes from HLD to LLD to code

Status: Accepted

Date: {{SETUP_DATE}}

Affects: process

Enforced by: `scripts/check-design-docs.mjs`, for the opening lines only

**Summary:** A larger feature gets an approved high-level design, then an approved low-level design, and only then code.

## Context

An agent builds quickly, so a wrong direction or a detail nobody discussed turns into a lot of code before anyone sees it.

## Decision

- **HLD** (`hld.md`): decisions, flow, and which pieces of the app are reused, extended or added.
- **LLD** (`lld.md`): interfaces, data, storage and what users see.
- Each has a status, which becomes `approved` only when the user says so. Code waits for the LLD's approval.
- An approved design names the decision records that later features have to follow, or says why there are none. Later work reads the records, not every earlier design.
- A design doc and its task link to each other, so neither is forgotten.

## Consequences

- The user discusses the details before anything is built.
- It's too much for a small change, which needs only a task.

## Alternatives rejected

- **Going from the HLD straight to code:** the details would be decided while coding, without the user seeing them.
- **One design document for both levels:** its name wouldn't say how detailed it is, and approving the direction would seem to approve the details.
