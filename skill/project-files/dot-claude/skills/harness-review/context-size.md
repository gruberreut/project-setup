# Initial context size

The words loaded into every session (`wc -w`): the root `CLAUDE.md` + `AGENTS.md` (budget 1,500 together) + the project memory index `MEMORY.md`. The descriptions of the repo's skills load too; they have their own column, outside the total. Each harness review's PR adds one row, measured after its changes, with its PR number in "After" (`review PR #<N>`). The first row is marked `baseline`: measured when the project was set up. A change outside a review that cuts the files a lot may add a row too, named for its task; it doesn't count as a review. `/harness-review` reads it for the trend and the date of the last review; `is-review-due.mjs`, next to this file, reads the last review's row to say when the next one is due.

| Date | After | `CLAUDE.md` | `AGENTS.md` | `MEMORY.md` | Total | Skill descriptions |
|---|---|---|---|---|---|---|
{{BASELINE_ROW}}
