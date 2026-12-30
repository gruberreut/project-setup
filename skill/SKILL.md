---
name: project-setup
description: Sets up a new application project with a proven way of working with an AI agent, or adds a part, such as a mobile app, an API or a service, to a project that already has it.
argument-hint: "[add a mobile app, an API, a service...]"
disable-model-invocation: true
---

# Project setup

Sets up the project in the current folder, from the user's idea to an open PR with the first design and tasks. The steps' files call the skill's folder `<skill>`. It is:

`${CLAUDE_SKILL_DIR}`

## What the user typed after the command

> $ARGUMENTS

If there's nothing here, step 3 alone decides what follows. Otherwise, it's what the user wants, in their own words. It isn't an approval, and it doesn't replace a step:

- **Something to add, and step 3 finds application code:** before the fit check, compare it with the parts that the project has. If it's a feature of one of them, such as a new page in the web app, say that it's a normal task which doesn't need this skill, and that they can ask for it in a new session. Then stop. If it could be either, ask.
- **Something to add, but there's no application code:** say that there's no application here to add it to yet. If the folder isn't connected to a GitHub repo, ask first whether the application is already in one: step 3 says how to go on with its address. Otherwise, ask whether to set up a new project, or whether they meant another folder.
- **Something to add, and a setup that didn't finish:** say that the setup has to be finished first, and that they can type the command again after its PR is merged. Offer to continue the setup, and don't add the request to its plan.
- **Anything else,** such as a description of the app: use it in the interview like an answer the user already gave.

Whenever you ask the user to type the command again, include this text in it.

## Steps

Read a step's file in full whenever you start or continue that step, even if you read it earlier: a long conversation gets summarized, and details are lost. Go on only when its "Done when" line is true.

1. **Check for a newer version:** `<skill>/steps/1-check-version.md`
2. **Check the prerequisites:** `<skill>/steps/2-check-prerequisites.md`
3. **Look at the folder and its GitHub repo:** `<skill>/steps/3-look-at-folder.md`. It decides what follows:
   - a setup that didn't finish: `<skill>/steps/continue-setup.md`
   - application code: `<skill>/steps/fit-check.md`, then step 4
   - neither: step 4
4. **Interview:** `<skill>/steps/4-interview.md`
5. **Check what the plan depends on:** `<skill>/steps/5-check-dependencies.md`
6. **Plan:** `<skill>/steps/6-plan.md`
7. **Carry out the plan:** `<skill>/steps/7-set-up-project.md` for a new project, `<skill>/steps/7-add-part.md` for a new part
8. **Finish:** `<skill>/steps/8-finish.md`

Steps 1 to 3 are one quick check. Read their three files together, then run their scripts in one command:

```bash
bash "<skill>/scripts/check-for-update.sh"; bash "<skill>/scripts/check-prerequisites.sh"; node "<skill>/scripts/look-at-folder.mjs" .
```

Then send one short message with what matters from all three, and at most one question.

## In every step

- Before the user approves the plan, change nothing in the project or on GitHub. The one exception is cloning the project's own repo into an empty folder, with the user's OK.
- Ask one question per message, and wait for the answer.
- When a check answers "unknown", show what it's based on and ask. Never take it as a yes.
- When the skill can't go on, say why and what the user can do, and stop. Don't work around it.
