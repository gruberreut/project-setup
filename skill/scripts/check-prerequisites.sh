#!/usr/bin/env bash
# Checks everything that a setup needs, whatever the project's stack. Lists all that's
# missing at once, each with the reason and the fix. Installs and changes nothing.
#
# Exit 1 means that something is missing, or that GitHub couldn't be reached.
# Not a Node script, since it must be able to say that Node is missing.
set -uo pipefail
unset CDPATH # with it, cd could go to another folder, and prints where it went
scripts_folder=$(cd "$(dirname "$0")" && pwd -P) || exit 1
TIME_LIMIT_IN_SECONDS=20

failed=0
report() { # <what's wrong, and why it matters> <the fix>
  [ "$failed" -eq 1 ] || printf 'The setup needs these first:\n'
  failed=1
  printf '\n- %s\n  Fix: %s\n' "$1" "$2"
}

case "$(uname -s)" in
  Darwin | Linux) ;; # WSL is Linux too
  *)
    report "This system ($(uname -s)) isn't supported. The git hooks and setup scripts are shell scripts, which run on macOS, Linux and Windows inside WSL." \
      "on Windows, install WSL (https://learn.microsoft.com/windows/wsl/install) and run Claude Code inside it"
    exit 1
    ;;
esac

# Linux package managers often have versions that are too old, so without Homebrew the
# fix is the official page. `brew install` also updates what Homebrew installed before.
how_to_install() { # <Homebrew formula> <official page>
  if command -v brew >/dev/null; then echo "brew install $1"; else echo "$2"; fi
}

git_is_new_enough() {
  [[ "$1" =~ ([0-9]+)\.([0-9]+) ]] || return 1
  [ "${BASH_REMATCH[1]}" -gt 2 ] || { [ "${BASH_REMATCH[1]}" -eq 2 ] && [ "${BASH_REMATCH[2]}" -ge 41 ]; }
}

# On a Mac without the developer tools, git exists but only fails.
if ! git_version=$(git --version 2>/dev/null); then
  report "Git isn't installed. The project's history, hooks and PRs need it." "$(how_to_install git https://git-scm.com/downloads)"
else
  git_is_new_enough "$git_version" ||
    report "Git is too old ($git_version). The commit hook's check for secrets needs 2.41 or later." "$(how_to_install git https://git-scm.com/downloads)"
  # Both can also come from the environment. useConfigOnly stops git from guessing.
  if ! git -c user.useConfigOnly=true var GIT_AUTHOR_IDENT >/dev/null 2>&1 || ! git -c user.useConfigOnly=true var GIT_COMMITTER_IDENT >/dev/null 2>&1; then
    [ -n "$(git config --get user.name)" ] ||
      report "Git doesn't know your name, which every commit needs." 'git config --global user.name "Your Name"'
    [ -n "$(git config --get user.email)" ] ||
      report "Git doesn't know your email address, which every commit needs." 'git config --global user.email "you@example.com"'
  fi
fi

node_page=https://nodejs.org/en/download
if ! command -v node >/dev/null; then
  report "Node isn't installed. The process checks need it, whatever the project's stack." "$(how_to_install node "$node_page")"
elif ! node_message=$(node "$scripts_folder/../project-files/scripts/require-node-version.mjs" 2>&1); then
  # A Node that's older still can't even read the script, and prints a stack trace.
  [[ "$node_message" == *"is too old"* ]] || node_message="Node $(node --version 2>/dev/null) can't run the skill's scripts."
  report "$node_message The process checks need it, whatever the project's stack." \
    "$(how_to_install node "$node_page"), or the version manager that installed this Node, such as nvm"
fi

gitleaks_page=https://github.com/gitleaks/gitleaks#installing
if ! command -v gitleaks >/dev/null; then
  report "Gitleaks isn't installed. The commit hook looks for secrets with it." "$(how_to_install gitleaks "$gitleaks_page")"
elif ! gitleaks git --help >/dev/null 2>&1; then
  report "Gitleaks is too old: it has no \`gitleaks git\` command, which the commit hook uses. It needs 8.19 or later." "$(how_to_install gitleaks "$gitleaks_page")"
fi

pushes_with_gh_login() {
  [ "$(gh config get git_protocol --host github.com 2>/dev/null)" = https ] &&
    [[ "$(git config --get-urlmatch credential.helper https://github.com 2>/dev/null)" == *"auth git-credential"* ]]
}

check_workflow_permission() { # <the headers of GitHub's answer>
  pushes_with_gh_login || return
  local line scopes="" scopes_are_known=0
  while IFS= read -r line; do
    [[ "$line" == "X-Oauth-Scopes:"* ]] || continue
    scopes=${line#*:}
    scopes_are_known=1
  done <<<"${1//$'\r'/}"
  if [ "$scopes_are_known" -eq 0 ]; then
    note="Couldn't check whether the GitHub CLI's login may change CI files, because GitHub doesn't list the permissions of this kind of token. If it may not, GitHub rejects the push of the CI workflow. A fine-grained token needs write access to \"Workflows\"."
  elif [[ ",${scopes// /}," != *,workflow,* ]]; then
    local fix="gh auth refresh --hostname github.com --scopes workflow"
    [ -z "$token_variable" ] || fix="give the token in $token_variable the \`workflow\` scope"
    report "The GitHub CLI's login doesn't have the \`workflow\` permission. Git pushes with this login, and GitHub would reject a push that changes CI files." "$fix"
  fi
}

note=""
# The GitHub CLI uses a token from these before its own login, and can't change it.
token_variable=""
[ -z "${GITHUB_TOKEN:-}" ] || token_variable=GITHUB_TOKEN
[ -z "${GH_TOKEN:-}" ] || token_variable=GH_TOKEN

if ! command -v gh >/dev/null; then
  report "The GitHub CLI isn't installed. It creates the repo, the PRs and the rules on \`main\`." "$(how_to_install gh https://github.com/cli/cli#installation), then gh auth login"
else
  # Not `gh auth status`: without a connection, it says that the login is invalid.
  # --silent leaves out the answer itself, which holds the user's details.
  answer=$("$BASH" "$scripts_folder/run-with-time-limit.sh" "$TIME_LIMIT_IN_SECONDS" gh api --hostname github.com --include --silent user 2>&1)
  status=$?
  if [ "$status" -eq 0 ]; then
    check_workflow_permission "$answer"
  elif [ "$status" -eq 4 ]; then # the GitHub CLI's status for a missing login
    report "The GitHub CLI isn't logged in to github.com. It creates the repo, the PRs and the rules on \`main\`." "gh auth login"
  elif [[ "$answer" == *"HTTP 401"* ]]; then
    fix="gh auth login"
    [ -z "$token_variable" ] || fix="replace the token in $token_variable, or unset it and run gh auth login"
    report "GitHub no longer accepts the GitHub CLI's login. It creates the repo, the PRs and the rules on \`main\`." "$fix"
  elif [[ "$answer" =~ HTTP\ ([0-9]{3}) ]]; then
    report "Couldn't check the GitHub CLI's login: GitHub answered with an error (HTTP ${BASH_REMATCH[1]})." "try again later, or see https://www.githubstatus.com"
  else
    report "Couldn't reach GitHub, so the GitHub CLI's login wasn't checked. The setup needs a connection." "check the network, then try again"
  fi
fi

[ "$failed" -eq 1 ] || echo "Everything the setup needs is installed and logged in."
[ -z "$note" ] || printf '\nNote: %s\n' "$note"
exit "$failed"
