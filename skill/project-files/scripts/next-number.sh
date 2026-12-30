#!/usr/bin/env bash
# Prints the next free number for a new file:
#   section   a task section, e.g. 103; never the bug number
#   bug       a known bug, e.g. 0.25, under the bug number in scripts/process-settings.json
#   decision  a decision record, as four digits; every decisions/ folder shares them
# It reads the numbers in the file names, in the working tree and on every remote
# branch, so a number already taken on an open PR's branch isn't handed out again.
set -euo pipefail

kind="${1:-}"
case "$kind" in
  section|bug|decision) ;;
  *) echo "usage: $0 section|bug|decision" >&2; exit 1 ;;
esac

unset CDPATH # with it, cd could go to another folder, and prints where it went
cd "$(dirname "$0")/.."
bug_task_number=$(node scripts/process-settings.mjs --bug-task-number)

case "$kind" in
  section)  number_in_path='s#^tasks/(.*/)?(p[1-3]-)?([0-9]+)-[^/]*\.md$#\3#p';     format='%d\n' ;;
  bug)      number_in_path="s#^tasks/(.*/)?(p[1-3]-)?$bug_task_number\\.([0-9]+)-[^/]*\\.md\$#\\3#p"; format="$bug_task_number.%d\\n" ;;
  decision) number_in_path='s#^(.*/)?decisions/([0-9]{4})-[^/]*\.md$#\2#p';         format='%04d\n' ;;
esac

# A new project may not have its remote yet.
if git remote get-url origin >/dev/null 2>&1; then
  git fetch --quiet --prune origin || echo "warning: git fetch failed; counting the remote branches as last fetched" >&2
fi

highest=$(
  {
    git ls-files --cached --others --exclude-standard
    for ref in $(git for-each-ref --format='%(refname)' refs/remotes/origin | grep -v '/HEAD$'); do
      git ls-tree -r --name-only "$ref"
    done
  } | sed -nE "$number_in_path" | sort -n | tail -1
)

# 10# keeps a leading zero from being read as octal.
next=$(( 10#${highest:-0} + 1 ))
if [ "$kind" = section ] && [ "$next" -eq "$bug_task_number" ]; then next=$(( next + 1 )); fi
printf "$format" "$next"
