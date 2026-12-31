# Check the prerequisites

Done when: `check-prerequisites.sh` says that everything is installed and logged in. Then it exits with 0.

If something is missing, show the whole list at once, each with its reason and fix. A note at the end of the output doesn't stop the setup, but pass it on. Then, by kind of fix:

- **Installing a tool:** offer to run it. Show the exact command, and run it only once the user agrees to that command. If the fix is a web page, the user installs it from there.
- **Git's name and email:** take what's missing from the user's GitHub account, so do this after any login fix:

  ```sh
  gh api --hostname github.com user --jq '"name: \(if (.name // "") == "" then .login else .name end)", "email: \(if (.email // "") == "" then "\(.id)+\(.login)@users.noreply.github.com" else .email end)"'
  ```

  It prints the username if the profile has no name, and GitHub's no-reply address if the account shows no public email. Show the filled-in commands, say where the values come from and that every commit in the public repo shows them, and run the commands once the user agrees or gives other values. Ask for the values only if GitHub doesn't give them.
- **Logging in, or changing the login's permissions:** always the user's own step, in their own terminal. Give the command, and wait until they say it's done.
- **No connection, or an error from GitHub:** this isn't a missing login, so don't suggest logging in. The setup can't go on until GitHub answers.
- **An unsupported system:** stop.

After the fixes, run `check-prerequisites.sh` again, and `look-at-folder.mjs` too: without Node, Git or a logged-in GitHub CLI, what it said before is incomplete.

If the user declines something, stop. Say what's still missing, and that typing `/project-setup` later starts the checks again.
