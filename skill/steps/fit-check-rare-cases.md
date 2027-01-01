# Rare cases in the fit check

Done when: you followed the section you were sent to. Then go back to the line that sent you here, in `<skill>/steps/fit-check.md` or another file, and go on from it. The other sections don't apply, unless a line names them too.

A case that rules the project out doesn't end the fit check. Go on with the other questions, and send everything in one result.

## No GitHub repo

Ask whether the project has one.

- **Yes:** ask the user to start the skill in a clone of it, and stop.
- **No:** the project doesn't fit, since nothing runs checks on its PRs. That's a result, not a temporary problem: skip the rest of "The repo and temporary problems", and go on with the questions below it.

## No settings file

- **The bug number:** `tasks/README.md` or the names in `tasks/bug/` show it. If nothing shows it, use 0.
- **The existing parts:** take them from the agent guide and the folders that have a project file such as `package.json`, and ask the user whether the list is right. If a part is in the repo's root instead of a folder of its own, the project doesn't fit: the settings file can't describe it, and moving it is separate work.

## CI doesn't run on `main`

Use the last merged PR instead. The `gh pr list` command under "Can a part be added safely?" finds it. Then:

```bash
gh pr checks <number> --repo <repo> --json name,bucket,workflow
```

## Another hook tool

The project doesn't fit. This also holds when the tool's files are in the repo but it isn't active in this clone.

Explain that git uses one hooks folder at a time, so turning on `.githooks/` would silently turn the others off, or the reverse. The process does the same job with git's own hooks. Suggest removing the tool first, as separate work with its own PR, after noting what its hooks do: once `.githooks/` is there, those checks can be added to its hooks. Don't offer to do it now.

## The older kind of rule on `main`

GitHub calls it "branch protection". "The first command" and "the second command" are the two in `fit-check.md` that show the rules. Both kinds of rules apply together, so what either requires counts.

**If the user is an admin,** the second command shows all that it requires.

**If not,** that command answers "Not Found" whether or not there's such a rule. Use this instead:

```bash
gh api "repos/<repo>/branches/main" --jq .protection
```

- **`enabled` is `false`:** there's no rule of the older kind.
- **`enabled` is `true`:** there is one, and `contexts` lists the checks it requires. GitHub doesn't show what else it requires, such as a PR or an approval. That's unknown, even if the first command shows rules that are right: ask the user to find out from an admin.

## The user isn't an admin

Their permission on the repo can stop the skill, even if the project fits. If `gitHub.userIsAdmin` is missing or `unknown`, find it out first: `gh repo view <repo> --json viewerPermission`. With `ADMIN`, nothing here applies. If that doesn't answer it either, ask.

In these two cases, show the result, say what stops the skill and why, and stop before the interview. If both apply, name only the Admin role:

- **The rules on `main` are a gap, and the user isn't an admin:** only an admin can fill it. If an organization owns the repo, the user can ask one of its admins for the Admin role, and then type the command again. If a person owns it, only they are an admin, so they have to add the part themselves.
- **The permission is `READ` or `TRIAGE`:** the user can't push the part's branch. They can ask an admin or the owner for write access, and then type the command again.

Otherwise, go on.
