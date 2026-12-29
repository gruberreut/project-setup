# Check for a newer version

Done when: the skill is current, or the user chose to go on, or it couldn't be checked.

`check-for-update.sh` always exits with 0. What it prints decides:

- **Nothing:** the skill is current. Don't mention it.
- **An update command:** say that a newer version is available, and offer to run that command.
  - If the user agrees, run it, ask them to type `/project-setup` again so the new version loads, and stop. If it fails, say so in one line and go on.
  - If they decline, go on.
- **Anything else:** pass it on in one line, and go on.

Don't comment on the clone's branch or its uncommitted changes.
