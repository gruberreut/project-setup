---
name: learn-from-feedback
description: Turn the user's review feedback on a commit, diff or PR into a lasting principle and a guard against a repeat — an automatic check where cheap, otherwise a proposed guide. Use whenever the user's feedback on the work asks for a change, corrects something, suggests a better way, or shows that something was unclear (a question can be feedback).
---

# Learn from feedback

Fixing what the user pointed out isn't enough: the same mistake should not reach them again. After each piece of feedback, fix it, then run these steps. Feedback is any message about the work that asks for a change, corrects something, suggests a better way, or shows that something was unclear, even when it's worded as a question. A question asked only to understand the work, whose answer changes nothing, isn't.

## 1. State the principle

One general sentence, not about this diff: "A boolean names the condition it checks", not "rename `ready` to `isLoaded`".

## 2. Check whether something already covers it

Don't read large docs whole. Use what is already in context (the root and the parts' `AGENTS.md` and `CLAUDE.md` files), then grep with 2–3 phrasings of the principle over:

- the checks: each part's lint and type-check configuration, `scripts/` (the doc-path, decision-record and task checks), the hooks (`.githooks/`, `.claude/hooks/`) and `.github/workflows/`;
- the guides: the root and the parts' `guidelines/`, `.claude/skills/`, the `decisions/` folders and the architecture pages.

Read only the matching sections. The result is one of:

- **a rule I broke** (give its file and line);
- **a check that should have caught it** and didn't;
- **a new gap**: nothing matches;
- **a one-off** that needs nothing, because it can't recur in a way a rule would describe.

A duplicate missed here is caught later by `/harness-review` check 4.

## 3. Pick the cheapest fix

In this order:

1. **An automatic check**: a lint rule, test, CI script, hook or `/finish-pr` audit step. For a check that missed it, fix that check.
2. **A guide loaded only when needed**: `guidelines/` (or the part's own) or a skill.
3. **The always-loaded files** (`CLAUDE.md`, `AGENTS.md`), only as a last resort, with an estimate of the words added. Never the user's project memory, not even for how the user likes to work with the agent.

A check catches a mistake only after it's made. When the principle shapes a design choice (which part owns some logic, how something is split), where a rejection after the fact wastes the work, also propose a one-line guide (`/harness-review` § Balance).

## 4. Land it, with the right approval

- **Cheap automatic check**: add it to the current PR without asking, and tell the user in the same turn: the file, what it catches, and that it fails on the code before the fix and passes after. Cheap means deterministic, no new dependency, a few seconds at most, and no false alarms on the current code.
- **Costly check** (a new dependency, a slow step, a new CI job or ruleset change, or a heuristic that may raise false alarms): propose it and wait. The user decides whether it's worth it.
- **Any guide**: propose the text, where it goes and its word cost, and wait.
- A fix that doesn't belong in this PR becomes an item in a task file instead, in the same PR.

Tell the user the result in the same turn, in a line or two: the principle, what already covers it, and the guard you added or propose. Without that, neither of you can see that the steps were skipped.

Committing still follows `AGENTS.md` § Execution Approval Policy.

## 5. Ask whether it would help other projects

If the project-setup skill is installed (`~/.claude/skills/project-setup`) and the improvement to the process would help any project, ask the user whether to suggest it there. If they agree, open a GitHub issue in the skill's repo (`git -C ~/.claude/skills/project-setup remote get-url origin`) with the principle, the guard and the reason. Describe it in general terms, and link only to public repos, since the issue is public.

## Record the outcome

In the PR's "How AI was used" section, end the line for the correction (or for a slip you caught) with what it led to:

- `→ check: <file>`: a check added or fixed;
- `→ guide: <file>`: a guide added or changed that would prevent the same mistake elsewhere. If the file is only the thing that was corrected, the outcome is `→ one-off`;
- `→ rule: <file:line>`: an existing rule broken, with nothing added (no cheap check, and the rule already says it);
- `→ task § N`: the fix is a task item;
- `→ one-off`: nothing needed.

`/harness-review` check 3 uses these tags to skip what was already fixed, count repeated breaches of a rule, and spot a fix that didn't work.
