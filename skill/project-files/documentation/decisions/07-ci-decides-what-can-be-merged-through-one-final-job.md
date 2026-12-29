# {{RECORD_NUMBER}}. CI decides what can be merged, through one final job

Status: Accepted

Date: {{SETUP_DATE}}

Affects: process

Enforced by: `scripts/check-ci-jobs.mjs`, and the rules on `main` in GitHub

**Summary:** GitHub lets a PR merge only when the CI job `all-checks-passed` succeeds, and that job succeeds only when every other one did.

## Context

The git hooks can be skipped or never turned on, so something outside the developer's computer has to decide. GitHub's rules list required jobs by name. A new part's job that nobody adds to that list could fail without blocking a merge, and nothing in the repo would show it.

## Decision

- Every check that matters runs in `.github/workflows/pr-checks.yml`, on each PR and again on `main` after the merge.
- Each part has a job with its name, which runs the part's `check-all.sh`.
- `all-checks-passed` waits for all the other jobs, and is the only job that the rules on `main` require.
- It always runs, because GitHub counts a skipped job as passed.

## Consequences

- Adding a part changes only files in the repo, not the settings on GitHub.
- The check reads the workflow as text, so its layout has to stay simple.
- Branches don't have to be up to date before merging, so two PRs that break only together are found on `main`, after the merge.

## Alternatives rejected

- **Requiring each job by name:** the list is outside the repo, where a missing job is easy to overlook.
- **One job for all checks:** it runs them one after the other, and the PR doesn't show which part failed.
- **Relying on the git hooks:** nothing would check a commit that skipped them.
