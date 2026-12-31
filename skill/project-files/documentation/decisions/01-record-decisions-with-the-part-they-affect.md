# {{RECORD_NUMBER}}. Record each decision in its own file, with the part it affects

Status: Accepted

Date: {{SETUP_DATE}}

Affects: process

Enforced by: `scripts/decisions/check-decisions.mjs`, for the format only

**Summary:** Each significant decision is one short numbered file, in the `decisions/` folder of the part it affects or in the shared one.

## Context

Without the reason at hand, an agent or a person can undo a deliberate choice. When decisions are spread over long documents, checking one means searching all of them, and outdated ones get edited inside long sections.

## Decision

- **One file per decision**, following `documentation/templates/decision-record.md`. Other documents link to it instead of repeating it.
- **Place:** `decisions/` in the part it affects. A decision about several parts, or about how we work, goes in `documentation/decisions/` and names what it affects.
- **One number sequence** across all the folders, so a number names one file, and moving a record keeps its number.
- **The index is printed on demand** by `scripts/decisions/decision-index.mjs`.
- **What gets a record:** a decision with a real alternative, which someone without the reason could undo or build against at a real cost. In a design, it's one that a later feature would have to follow; the others stay in the design.
- **A changed decision gets a new record.** The old one only gets a new status.

## Consequences

- An agent reads only the records for its area, and each part keeps its own reasons if it's ever split out.
- Smaller changes are explained only in their commit message.
- An approved design must name its records, or say why there are none, but no check can tell whether the list is complete. Nothing else forces an agent to read or write a record: the agent guide and `guidelines/FINISHING_A_BRANCH.md` prompt for it. If records are still missing, reconsider a skill or a hook.

## Alternatives rejected

- **One long document:** a single place to look, but slow to search, and outdated entries pile up in it.
- **One folder for every record:** it would have to be split once the parts stand on their own.
- **A committed index file:** easier to browse, but every new record changes it, so open PRs would conflict in it.
