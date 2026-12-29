#!/usr/bin/env bash
# Looks for secrets with Gitleaks. The commit hook and CI both use it.
#   --staged    the staged changes
#   --history   every commit that the current one is built on, not other branches
#
# Gitleaks reads git's output, and reports no secrets when it can't: when git fails,
# colors its output, or takes a file for binary because of .gitattributes or a NUL byte.
# Each scan below rules these out.
#
# Known limitation: --staged misses a file that .git/info/attributes hides. Only this
# clone has that file, so CI still finds the secret.
set -uo pipefail
unset CDPATH # with it, cd could go to another folder, and prints where it went
cd "$(dirname "$0")/.."

fail() {
  printf '%s\n' "$1" >&2
  exit 1
}

run_gitleaks() {
  GIT_CONFIG_COUNT=2 \
    GIT_CONFIG_KEY_0=color.ui GIT_CONFIG_VALUE_0=false \
    GIT_CONFIG_KEY_1=color.diff GIT_CONFIG_VALUE_1=false \
    gitleaks git --redact --verbose --no-banner "$@"
}

scan_staged() {
  git diff --cached >/dev/null || fail "Git can't list the staged changes (see above)."
  # Gitleaks runs git diff itself, without a way to add --text. Instead, git reads its
  # attributes from a tree that marks every file as text (Git 2.41 or later).
  local attributes tree
  attributes=$(printf '* diff\n' | git hash-object -w --stdin) &&
    tree=$(printf '100644 blob %s\t.gitattributes\n' "$attributes" | git mktree) || fail "Git can't store the scan's settings (see above)."
  GIT_ATTR_SOURCE=$tree run_gitleaks --pre-commit --staged
}

scan_history() {
  [ "$(git rev-parse --is-shallow-repository)" = false ] || fail "This clone doesn't have the whole history, so it can't be scanned. Run git fetch --unshallow, or set fetch-depth: 0 in CI."
  local as_text="--text --no-textconv" options failed=0
  # Without --remerge-diff, what someone adds inside a merge commit isn't scanned. It
  # skips merges of three or more branches, which the second scan covers.
  for options in "$as_text --remerge-diff HEAD" "$as_text -m --min-parents=3 HEAD"; do
    git log -p -U0 $options >/dev/null || fail "Git can't read the whole history (see above). This needs Git 2.36 or later."
    run_gitleaks --log-opts="$options" || failed=1
  done
  return "$failed"
}

case "${1:-}" in
  --staged | --history) ;;
  *) fail "usage: $0 --staged|--history" ;;
esac
command -v gitleaks >/dev/null || fail "Gitleaks isn't installed, so nothing can be checked for secrets.
Install it with \`brew install gitleaks\`, or see
https://github.com/gitleaks/gitleaks#installing. Then run scripts/setup.sh."

if [ "$1" = --staged ]; then
  scan_staged || fail "Gitleaks found a secret in the staged changes, or couldn't run (see above). Move a
real secret out of the repo. If the user confirms that it's a false alarm, add a
comment with \`gitleaks:allow\` on the same line, or, in a file that can't hold
comments, add the fingerprint above to .gitleaksignore."
else
  scan_history || fail "Gitleaks found a secret in a commit, or couldn't run (see above). Revoke a real
secret: deleting it in a later commit doesn't help once it was pushed. Once the user
confirms that it's revoked or a false alarm, add its fingerprint to .gitleaksignore
without the commit at the start, as <file>:<rule>:<line>. A squash merge gives the
change a new commit."
fi
