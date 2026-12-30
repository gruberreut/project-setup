#!/usr/bin/env bash
# Run with a Node older than the skill's scripts support. Checks that each of them
# stops with a message, instead of doing nothing and reporting success.
set -uo pipefail
unset CDPATH # with it, cd could go to another folder, and prints where it went
cd "$(dirname "$0")/.."

checked=0
failed=0
while IFS= read -r script; do
  checked=$((checked + 1))
  output=$(node "$script" 2>&1)
  status=$?
  if [ "$status" -eq 0 ] || [[ "$output" != *"is too old"* ]]; then
    echo "$script didn't refuse Node $(node --version) (exit $status): $output"
    failed=1
  fi
done < <(find skill -name '*.mjs' ! -name '*.test.mjs')

[ "$checked" -gt 0 ] || { echo "No scripts found"; exit 1; }
[ "$failed" -eq 0 ] && echo "All $checked scripts refuse Node $(node --version)."
exit "$failed"
