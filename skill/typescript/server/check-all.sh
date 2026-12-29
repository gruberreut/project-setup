#!/usr/bin/env bash
# All of this part's checks: the fast ones, then the tests. There's no build: it runs from source.
set -euo pipefail
cd "$(dirname "$0")"
./check-fast.sh
PATH="$PWD/node_modules/.bin:$PWD/../../node_modules/.bin:$PATH"
vitest run
