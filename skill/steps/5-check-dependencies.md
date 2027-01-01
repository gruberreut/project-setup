# Check what the plan depends on

Done when: every tool the chosen stacks need is installed, and any secret found in old commits is settled.

## Tools

Work out what each part needs on this computer to install its dependencies, run, test and build. Take it from the tools' current documentation, not from memory. For a part that uses the TypeScript preset, it's the Node version under `engines` in `<skill>/typescript/root/package.json`.

Check each one by running its version command. A stack may need a newer Node than step 2 did.

If something is missing or too old, list it all at once with the reason and the exact command, and run a command only once the user agrees to it. Then check the version again. If the user declines, offer to choose another stack, or stop.

## Secrets in old commits

If the folder or its GitHub repo has commits, follow `<skill>/steps/check-old-commits.md`. Otherwise skip this.

If you stop in this step, delete the temporary clone. Nothing is saved yet, so end the message with the confirmed summary from the interview: the user can paste it next time, and only needs to confirm it.
