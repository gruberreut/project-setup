# 0001. Prefer stable, mature tools

Status: Accepted

Date: 2026-12-28

Enforced by: nothing

**Summary:** The skill and its presets use tools that are proven and widely supported, and move to newer ones once those have proven themselves.

## Context

Every project the skill sets up starts with the tools chosen here, so a poor choice is repeated in each of them. In December 2026, newer tools for TypeScript were faster and already supported TypeScript 7, but parts of them were still incomplete, experimental or before version 1.0.

## Decision

When several tools meet a need, choose the stable and mature one: long in use, actively maintained, and working with the other tools we chose. A newer tool or major version is adopted once it meets the same test, not because it's newer.

This record is about the principle. The tools may change without replacing it. The choices when it was written:

- **TypeScript preset:** ESLint with `typescript-eslint`, Prettier, and TypeScript 6.0, the newest version `typescript-eslint` supported.
- **Secret scanning:** Gitleaks. It gets only security fixes now, but its successor was still young.

## Consequences

- New projects may start one major version behind, and move later.
- Someone has to notice when a newer tool is ready. Open issues in this repo track the known cases.
- Reconsider a tool when it stops getting security fixes, or when it holds back another tool we need.

## Alternatives rejected

- **Oxlint and Oxfmt:** fast, with support for TypeScript 7, but their type-aware rules were described as incomplete and the formatter was at version 0.85.
- **Biome:** one tool for linting and formatting, but its rule for forgotten `await`s was still experimental.
- **Betterleaks:** made by the author of Gitleaks as its successor, but much newer and less widely used.
