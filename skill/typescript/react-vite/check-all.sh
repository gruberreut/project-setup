#!/usr/bin/env bash
# All of this part's checks: the fast ones, then the tests and the build.
set -euo pipefail
unset CDPATH # with it, cd could go to another folder, and prints where it went
cd "$(dirname "$0")"
./check-fast.sh
PATH="$PWD/node_modules/.bin:$PWD/../../node_modules/.bin:$PATH"
vitest run
vite build
