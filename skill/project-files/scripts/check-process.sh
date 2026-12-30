#!/usr/bin/env bash
# Runs every check of the task files, docs and CI jobs, and reports all that fail, not only
# the first.
set -uo pipefail
unset CDPATH # with it, cd could go to another folder, and prints where it went
cd "$(dirname "$0")/.."

failed=0
for script in tasks/check-tasks-consistency check-design-docs decisions/check-decisions check-doc-paths check-ci-jobs; do
  node "scripts/$script.mjs" || failed=1
done
exit "$failed"
