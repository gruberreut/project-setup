#!/usr/bin/env bash
# Run once in each new clone: checks the tools that the git hooks need, then turns
# the hooks on. Safe to run again.
set -uo pipefail
unset CDPATH # with it, cd could go to another folder, and prints where it went
cd "$(dirname "$0")/.."

failed=0
report() {
  printf '%s\n' "$1" >&2
  failed=1
}

if ! command -v node >/dev/null; then
  report "Node isn't installed. The process checks need it: https://nodejs.org/en/download"
else
  node scripts/require-node-version.mjs || failed=1
fi

if ! command -v gitleaks >/dev/null; then
  report "Gitleaks isn't installed. The commit hook looks for secrets with it: brew install gitleaks, or https://github.com/gitleaks/gitleaks#installing"
elif ! gitleaks git --help >/dev/null 2>&1; then
  report "Gitleaks is too old: it has no \`gitleaks git\` command. Update it to 8.19 or later."
fi

git_is_new_enough() {
  [[ "$1" =~ ([0-9]+)\.([0-9]+) ]] || return 1
  [ "${BASH_REMATCH[1]}" -gt 2 ] || { [ "${BASH_REMATCH[1]}" -eq 2 ] && [ "${BASH_REMATCH[2]}" -ge 41 ]; }
}
if command -v git >/dev/null; then
  # An older Git ignores a setting that the secret scan relies on, so the scan could
  # miss a secret without saying so.
  git_version=$(git --version)
  git_is_new_enough "$git_version" ||
    report "Git is too old ($git_version). The commit hook needs 2.41 or later to look for secrets: https://git-scm.com/downloads"
fi

if ! command -v git >/dev/null; then
  report "Git isn't installed: https://git-scm.com/downloads"
elif ! git rev-parse --git-dir >/dev/null 2>&1; then
  report "This folder isn't a git repo, so it has no hooks to turn on."
elif [ -n "$(git rev-parse --show-prefix)" ]; then
  report "This folder is inside another git repo, $(git rev-parse --show-toplevel), which would look for the hooks there. Run git init here first."
elif ! [ -x .githooks/pre-commit ] || ! [ -x .githooks/pre-push ]; then
  # Git skips a missing hook silently, and one that isn't executable.
  report ".githooks/pre-commit or .githooks/pre-push is missing or isn't executable, so git would skip it."
else
  # Git uses one hooks folder at a time, so turning ours on would silently turn off
  # any hook that's already in use.
  hooks_path=$(git config --get core.hooksPath)
  if [ -z "$hooks_path" ]; then
    active_hooks=$(find "$(git rev-parse --git-path hooks)" -maxdepth 1 ! -type d ! -name '*.sample' -perm -u+x 2>/dev/null)
    [ -z "$active_hooks" ] || report "Git already runs other hooks, which this would turn off. Move what they do into .githooks/, or remove them:
$active_hooks"
  elif [ "${hooks_path%/}" != .githooks ]; then
    report "Git already uses another hooks folder, which this would turn off: $hooks_path
\`git config --show-origin core.hooksPath\` shows where that's set."
  fi
fi

if [ "$failed" -ne 0 ]; then
  echo "The git hooks can't do their job until the above is fixed. Fix it, then run scripts/setup.sh again." >&2
  exit 1
fi
git config core.hooksPath .githooks || exit 1
echo "The git hooks are on."
