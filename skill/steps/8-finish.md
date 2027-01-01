# Finish

Done when: the user has the link to the open PR, chose whether to delete the saved plan, and then got the closing message with the two ways to go on.

## 1. Check that nothing is left

In `project-setup-plan.md`, every step is ticked, and "To clean up" says "Nothing". Stop any app that you started.

Then, on the open PR's branch, run `node scripts/tasks/task-index.mjs`, and note the first task it lists.

- **New project:** it must be a step of the MVP. If it isn't, correct the task files in the open PR, wait for its checks, and run it again.
- **New part:** it's whatever the project's own list gives. Don't change the list to get another one. If nothing is ready to start, note that.

## 2. Give the link, and ask about the plan

In one message:

- The link to the open PR, in a line or two what it holds, and why it's a PR: every change after the setup reaches `main` through one that the user reviews. For a new project, add that merging it doesn't approve the design, which stays a draft until the first task settles it.
- If the plan has a step for the throwaway PR: that the closed PR in GitHub's list, "Don't merge: shows that failing checks block a merge", was the test of the checks, and needs nothing.
- Anything the user should know that isn't in the PR, such as a need the plan lists as unmet.
- How to see the app running, as in "Show how to run it" below.
- One question: should the saved plan, `project-setup-plan.md`, be deleted? It isn't in git, and nothing uses it from now on. If they keep it, it counts as finished.

Don't add the next steps yet. Wait for the answer, and delete the file only on a clear yes.

### Show how to run it

Say in a line what runs so far. Then give the commands to copy into a terminal, starting with `cd` to the project's folder, the address to open, what the user should see there, and how to stop it. For example:

> The web app runs, but only shows its name. The features start with the tasks. To see it, run this in your terminal:
>
> ```bash
> cd <the project's folder>
> npm run dev --workspace apps/web
> ```
>
> Then open http://localhost:5173. You should see the app's name. Press Ctrl+C to stop it. If you'd rather have me start it, just ask.

- **Give only what you ran,** except as said below for a new part: take the command from the README, and the address from what the command printed. If you didn't run it in this session, run it now, check the answer, and stop it.
- **Several parts that run:** each gets its own command, in the order they must be started, and its own terminal if it keeps running. For an API, give a request to send and the answer to expect.
- **A part that doesn't run,** such as a library: give the command for its tests instead.
- **For a new part,** give that part's command, and those of the parts it needs. If an existing part needs something you don't have, such as a database or an `.env` file, don't start it: give the command from its guide, and say that you didn't try it and what it needs.
- **If the user asks you to start it,** do that in the background, give the address, and leave it running. If they say they're done, stop it. The question about the plan still needs its answer. If the app is still running at the closing message, start that message with a line that says so, with its address and the command that stops it.

## 3. Send the closing message

It comes last, so that nothing follows the two ways to go on. Adapt it to the project, and name the task in words, with its number only in parentheses:

> The setup is finished. Later, to add another part of the application, such as <an example that fits>, type `/project-setup add <the example>` in this folder. A new feature in an existing part doesn't need it: just ask for it.
>
> To go on:
>
> 1. Review and merge the PR: <link>
> 2. After the merge, open a new session in this folder, so that the project's agent guide is loaded, and type `/finish-pr`. It switches this folder from the PR's branch to an up-to-date `main`, deletes the merged branch, and says when it's time to review the agent's rules and checks. Do the same after every PR that you merge.
> 3. Then do one of these:
>    - **Start building:** ask "what's next?". The first task will be <the task in words> (§ <N>).
>    - **Add ideas:** list whatever comes to mind, in any order. The agent turns them into tasks.

For a new part whose own first task isn't the one listed first, name it too: the user can ask for it directly.

If the project has no `.claude/skills/finish-pr/`, give `git switch main` and `git pull` in step 2 instead, to run in a terminal in this folder.

If no task is ready to start, say that instead of naming one, and put "Add ideas" first.

Send nothing after it.
