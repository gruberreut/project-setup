# Check what the plan depends on

Done when: every tool the chosen stacks need is installed, and any secret found in old commits is settled.

## Tools

Work out what each part needs on this computer to install its dependencies, run, test and build. Take it from the tools' current documentation, not from memory. For a part that uses the TypeScript preset, it's the Node version under `engines` in `<skill>/typescript/root/package.json`.

Check each one by running its version command. A stack may need a newer Node than step 2 did.

If something is missing or too old, list it all at once with the reason and the exact command, and run a command only once the user agrees to it. Then check the version again. If the user declines, offer to choose another stack, or stop.

## Secrets in old commits

Skip this if neither the folder nor its GitHub repo has commits. Otherwise scan the folder if it has commits of its own (as step 3 defines it), or else the temporary clone from step 3. This runs the project's future scan script from the skill's folder, and copies nothing:

```bash
bash -c '. "<skill>/project-files/scripts/scan-for-secrets.sh" --history' "<folder to scan>/.git/scan"
```

Give the folder as an absolute path, and keep `/.git/scan` after it: the script works in the folder above `.git`. No such file is needed.

- **Exit 0:** nothing was found.
- **Any other exit code** can be a finding or an error. It's a finding only if the output has a block that starts with `Finding:`.
- **The clone doesn't have the whole history:** it can't be scanned yet. Offer to run `git fetch --unshallow` in it, then scan again.
- **Another error without a finding:** show it. The history counts as not scanned, so don't go on.
- **Findings:** show each one's file, line, rule and commit. Never show the secret itself, and don't open the commit to look at it. The script also says to edit `.gitleaksignore`: leave that out, since the plan does it. Ask about them one at a time: is it a false alarm, or was the secret revoked?
  - **Either:** it's settled. Note it as `<file>:<rule>:<line>`, which is its fingerprint without the commit at the start. The plan adds it to `.gitleaksignore`.
  - **Not sure:** give the command that shows it, `git show <commit>:<file>`, for the user to run in their own terminal, since its output would show you the secret. The service that the rule names, such as GitHub, lists which of its keys are still active. Then ask again.
  - **Neither, or still not sure:** stop. Explain that whoever can read the repo can use the secret, and that deleting it in a new commit doesn't help. The user revokes it where it was created, then types `/project-setup` again and answers that it was revoked.

If you stop in this step, delete the temporary clone. Nothing is saved yet, so end the message with the confirmed summary from the interview: the user can paste it next time, and only needs to confirm it.
