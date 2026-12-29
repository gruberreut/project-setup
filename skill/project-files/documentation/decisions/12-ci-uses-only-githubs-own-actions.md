# {{RECORD_NUMBER}}. CI uses only GitHub's own actions

Status: Accepted

Date: {{SETUP_DATE}}

Affects: process

Enforced by: nothing

**Summary:** Workflows use only GitHub's own actions (`actions/*`), at a major version, and install other tools at a fixed version with a verified checksum.

## Context

An action runs with the job's access to the repo. One from another publisher adds someone else to trust, and its tag can be moved to different code.

## Decision

- Workflows use only GitHub's own actions, at a major version such as `@v7`.
- Another tool is downloaded at a fixed version, and its checksum is verified, as in `scripts/install-gitleaks-for-ci.sh`.
- If an action from another publisher is ever needed, it's pinned to a full commit SHA and gets its own decision record.

## Consequences

- CI trusts no one beyond GitHub and the tools the project chose.
- Someone has to update the fixed versions by hand.

## Alternatives rejected

- **Ready-made actions for each tool:** shorter to write, but each adds a publisher to trust.
- **Pinning GitHub's own actions to a commit SHA too:** it guards against GitHub itself, which already runs the job, and makes every update harder to read.
