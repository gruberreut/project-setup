# CLAUDE.md

@AGENTS.md

## Claude Code

- `/finish-pr` is for once a PR exists: it checks an open PR, and cleans up after a merged one. Use it after every merge, instead of plain git commands.
- The hooks in `.claude/settings.json` only remind: you at a commit, and at the start of a session when git's own hooks are off, and the user when a harness review is due. The checks that block are git's own hooks.
- A part's guide loads when you work in its folder, through the `CLAUDE.md` there.
