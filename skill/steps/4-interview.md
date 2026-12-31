# Interview

Done when: the user confirmed the summary of everything that was chosen.

Ask only what's needed to set up the MVP, the smallest version worth using. Everything else becomes a task.

## Before the first question

Read every document and task file in the folder, and in the temporary clone if there's one. What they already answer is only confirmed: say what you understood and which file it's from, and ask whether it's right.

If the user pastes the summary of an earlier run, don't repeat the interview's questions, except for what it leaves out. For a new repo, still say and check what topic 7 does. Show it as in "The summary" and ask for one clear yes, even if the text says that it was confirmed.

## What a part is

The user may not know the word. The first time you use it, explain it in one sentence, with examples that fit the project: a part is a piece of the application with its own folder and its own checks, such as a web app, an API, a single microservice, or a library that other parts share.

## Topics for a new project

One topic per message, in this order, and one question in it: don't add a second decision to a message. Adapt the wording to the app.

If the user leaves a technical choice to you, such as with "whatever you suggest", take the default and say so. After the second time, offer to use the recommended choice for the remaining technical ones too. The summary marks them all as not chosen by the user.

1. **What the app does, and who it's for.**
2. **The MVP, and what can wait.** If the project is past its MVP, ask about the next milestone instead.
3. **How people use the MVP:** web, phone, command line, or other programs. Then propose only the parts the MVP needs, and have the user confirm them. If that depends on whether data is shared between people or devices, ask about it here.
4. **What the MVP stores or connects to.** Which database to use is a question of its own, asked with the stack in topic 5.
5. **The stack of each part,** one question per part. Say that TypeScript is the default and whether it fits this part, name only alternatives that are widely used for this kind of part, and ask the user to choose. If there's no good one, say so instead of naming a niche one. If another stack fits better, say so.
   - For a web part in TypeScript, then ask the same about its framework and build tool, in a message of its own. The default is React with Vite, which fits an app that runs only in the browser, such as one people log in to. For public pages that must be found in search or load fast on the first visit, propose a framework that renders on the server, such as Next.js or React Router.
6. **Anything already decided or required,** such as hosting.
7. **The project's name,** and the name of its GitHub repo if there's none yet. Say that the repo will be public, and under which account: `gh api user --jq .login`. Check that the name is free: `gh repo view <owner>/<name>` must not find a repo.

## Topics for a new part

If the user said what to add when they started the skill, confirm in one sentence how you understood it. Otherwise, start with an open question about what to add: a task about a part for later is a guess, not an answer. If the answer is a feature of an existing part, say that it's a normal task which doesn't need this skill, and stop.

Then ask only about that part, one topic per message: what it does, how it connects to the other parts, what it stores or connects to, its stack (as in topic 5), and anything already decided, such as its name.

## What not to ask

- **What can wait:** note it as a task, including ideas mentioned in passing and parts for later.
- **Smaller tools,** such as the linter or the test runner: the plan proposes them.
- **Folders:** a part goes in `apps/<name>`, or in `packages/<name>` if it's a library that other parts use. This holds for a single part too. Names are lowercase words joined by hyphens.
- **Design details:** what's unclear goes in the draft HLD's "Open questions".

## The summary

End with a summary of everything that was chosen:

- what the app does, and for whom
- the MVP, and what can wait
- each part, with its folder, language, framework and build tool
- what it stores or connects to
- anything already decided
- the names of the project and its GitHub repo

For a new part, leave out what the interview didn't cover.

Mark each default that the user didn't choose themselves, for example "React with Vite (default, not discussed)". Ask whether all of it is right.

If the user changes something, show the corrected summary and ask again. Go on only after a clear yes to the latest summary: an answer to another question, or "looks fine, but…", isn't one.
