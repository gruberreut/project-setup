# Finish

Done when: the user has the link to the open PR, chose whether to delete the saved plan, and then got the closing message with the two ways to go on.

## 1. Check that nothing is left

In `project-setup-plan.md`, every step is ticked, and "To clean up" says "Nothing". Stop any app that you started.

Then, on the open PR's branch, run `node scripts/tasks/task-index.mjs`, and note the first task it lists.

- **New project:** it must be a step of the MVP. If it isn't, correct the task files in the open PR, wait for its checks, and run it again.
- **New part:** it's whatever the project's own list gives. Don't change the list to get another one. If nothing is ready to start, note that.

## 2. Give the link, and ask about the plan

In one message:

- The link to the open PR, and in a line or two what it holds.
- Anything the user should know that isn't in the PR, such as a need the plan lists as unmet.
- One question: should the saved plan, `project-setup-plan.md`, be deleted? It isn't in git, and nothing uses it from now on. If they keep it, it counts as finished.

Don't add the next steps yet. Wait for the answer, and delete the file only on a clear yes.

## 3. Send the closing message

It comes last, so that nothing follows the two ways to go on. Adapt it to the project, and name the task in words, with its number only in parentheses:

> The setup is finished. Later, to add another part of the application, such as <an example that fits>, type `/project-setup add <the example>` in this folder. A new feature in an existing part doesn't need it: just ask for it.
>
> To go on:
>
> 1. Review and merge the PR: <link>
> 2. After the merge, bring this folder up to date, because it's still on the PR's branch. Open a terminal in this folder and run `git switch main`, then `git pull`.
> 3. Then open a new session in this folder, so that the project's agent guide is loaded, and do one of these:
>    - **Start building:** ask "what's next?". The first task will be <the task in words> (§ <N>).
>    - **Add ideas:** list whatever comes to mind, in any order. The agent turns them into tasks.

For a new part whose own first task isn't the one listed first, name it too: the user can ask for it directly.

If no task is ready to start, say that instead of naming one, and put "Add ideas" first.

Send nothing after it.
