#!/usr/bin/env bash
# Looks for secrets with Gitleaks. The commit hook and CI both use it.
#   --staged    the staged changes
#   --history   every commit that the current one is built on, not other branches
set -uo pipefail
cd "$(dirname "$0")/.."

fail() {
  printf '%s\n' "$1" >&2
  exit 1
}

# Without --remerge-diff, what someone adds inside a merge commit isn't scanned.
history_options="--remerge-diff HEAD"
case "${1:-}" in
  --staged)
    git_command=(git diff --cached --name-only)
    gitleaks_options=(--pre-commit --staged)
    ;;
  --history)
    [ "$(git rev-parse --is-shallow-repository)" = false ] || fail "This clone doesn't have the whole history, so it can't be scanned. Run git fetch --unshallow, or set fetch-depth: 0 in CI."
    git_command=(git log -1 --format= $history_options)
    gitleaks_options=(--log-opts="$history_options")
    ;;
  *) fail "usage: $0 --staged|--history" ;;
esac

command -v gitleaks >/dev/null || fail "Gitleaks isn't installed, so nothing can be checked for secrets.
Install it with \`brew install gitleaks\`, or see
https://github.com/gitleaks/gitleaks#installing. Then run scripts/setup.sh."

# When git fails, Gitleaks scans nothing and reports success.
"${git_command[@]}" >/dev/null || fail "Git can't list the changes to scan (see above). --history needs Git 2.36 or later."

# Gitleaks reads git's output, and reports no secrets when it can't: when the user's
# settings always color it, or .gitattributes hides a file's changes. An empty tree as
# the source of attributes ignores .gitattributes (Git 2.41 or later).
GIT_ATTR_SOURCE=$(git hash-object -t tree /dev/null) \
  GIT_CONFIG_COUNT=2 \
  GIT_CONFIG_KEY_0=color.ui GIT_CONFIG_VALUE_0=false \
  GIT_CONFIG_KEY_1=color.diff GIT_CONFIG_VALUE_1=false \
  gitleaks git "${gitleaks_options[@]}" --redact --verbose --no-banner && exit 0

if [ "$1" = --staged ]; then
  fail "Gitleaks found a secret in the staged changes, or couldn't run (see above). Move a
real secret out of the repo. If the user confirms that it's a false alarm, add a
comment with \`gitleaks:allow\` on the same line."
fi
fail "Gitleaks found a secret in a commit, or couldn't run (see above). Revoke a real
secret: deleting it in a later commit doesn't help once it was pushed. Once the user
confirms that it's revoked or a false alarm, add its fingerprint to .gitleaksignore.
If the line is still in the repo, also add a comment with \`gitleaks:allow\` to it."
