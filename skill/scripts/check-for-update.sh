#!/usr/bin/env bash
# Says whether a newer version of this skill is on GitHub. Changes nothing except what
# `git fetch` stores. Prints nothing when the skill is current, and always exits 0,
# since the setup can go on with the installed version.
set -uo pipefail
TIME_LIMIT_IN_SECONDS=15

cannot_check() {
  echo "Couldn't check for a newer version of the project-setup skill: $1. The setup can go on with the installed one."
  exit 0
}

unset CDPATH # with it, cd could go to another folder, and prints where it went
# pwd -P follows the link in ~/.claude/skills to the clone.
scripts_folder=$(cd "$(dirname "$0")" && pwd -P) || cannot_check "its folder can't be read"
command -v git >/dev/null || cannot_check "Git isn't installed"
# A copy of the skill could be inside an unrelated repo, such as one for dotfiles.
[ "$(git -C "$scripts_folder" rev-parse --show-prefix 2>/dev/null)" = "skill/scripts/" ] || cannot_check "it isn't installed from a clone of its repo"
clone=$(cd "$scripts_folder/../.." && pwd -P)

# Each of these could wait for a password or a click. Git uses the first that's set of
# GIT_SSH_COMMAND, core.sshCommand and GIT_SSH.
ssh_command=${GIT_SSH_COMMAND:-$(git -C "$clone" config --get core.sshCommand)}
[ -n "$ssh_command" ] || ssh_command=$(printf '%q' "${GIT_SSH:-ssh}")
export GIT_SSH_COMMAND="$ssh_command -o BatchMode=yes"
export GIT_TERMINAL_PROMPT=0 GCM_INTERACTIVE=never
# Empty, not unset: git would go on to core.askPass and SSH_ASKPASS.
export GIT_ASKPASS=

"$BASH" "$scripts_folder/run-with-time-limit.sh" "$TIME_LIMIT_IN_SECONDS" git -C "$clone" fetch --quiet origin >/dev/null 2>&1
case $? in
  0) ;;
  124) cannot_check "git fetch took longer than $TIME_LIMIT_IN_SECONDS seconds" ;;
  *) cannot_check "git fetch failed" ;;
esac

git -C "$clone" merge-base --is-ancestor refs/remotes/origin/main HEAD 2>/dev/null
case $? in
  0) ;;
  1)
    # The update command only works when the installed version has nothing of its own.
    git -C "$clone" merge-base --is-ancestor HEAD refs/remotes/origin/main || {
      echo "A newer version of the project-setup skill is available, but git can't fast-forward the installed one to it. The setup can go on with the installed one."
      exit 0
    }
    echo "A newer version of the project-setup skill is available. This command updates it:"
    printf '  git -C %q merge --ff-only origin/main\n' "$clone"
    ;;
  *) cannot_check "the clone has no origin/main to compare with" ;;
esac
exit 0
