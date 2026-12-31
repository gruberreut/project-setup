#!/usr/bin/env bash
# This part's formatting, linting and type checks. Runs them all, so that one run shows
# every problem.
set -uo pipefail
unset CDPATH # with it, cd could go to another folder, and prints where it went
cd "$(dirname "$0")" || exit 1
part_folder=$PWD
if ! [ -d ../../node_modules ]; then
  echo "The packages aren't installed. Run \`npm ci\` in the repo's root first." >&2
  exit 1
fi
PATH="$part_folder/node_modules/.bin:$part_folder/../../node_modules/.bin:$PATH"

failed=0
# From the root, because Prettier reads .prettierignore only from the folder it runs in.
(cd ../.. && prettier --check "$part_folder") || failed=1
eslint . --max-warnings 0 || failed=1
if ! tsc -p tsconfig.src.json; then
  failed=1
  echo "If TypeScript can't find a name such as console, fetch or process, read the comment in this library's tsconfig.src.json before you change any settings." >&2
fi
tsc -p tsconfig.test.json || failed=1
exit "$failed"
