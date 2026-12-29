#!/usr/bin/env bash
# Runs a command that uses the network, and stops it when it takes too long.
# macOS has no `timeout` command.
#
# Usage: run-with-time-limit.sh <seconds> <command> [argument]...
#   Exits with the command's own status, or with 124 when it was stopped.
set -uo pipefail
# Gives the command its own process group, so that what it started, such as ssh, is
# stopped with it.
set -m

seconds=$1
shift
"$@" </dev/null &
command_pid=$!
# Only for this script, whose Bash would report the end of a stopped command.
exec 2>/dev/null
# Asks first, so that git can remove its lock files and unfinished downloads.
stop_command() {
  local attempt
  kill -TERM -- "-$command_pid"
  for ((attempt = 0; attempt < 20; attempt++)); do
    kill -0 -- "-$command_pid" || return
    sleep 0.1
  done
  kill -KILL -- "-$command_pid"
}
trap 'stop_command; exit 130' INT TERM HUP

# Bash counts whole seconds, so the limit can end up to one second late, never early.
SECONDS=0
while kill -0 "$command_pid"; do
  if [ "$SECONDS" -gt "$seconds" ]; then
    stop_command
    wait "$command_pid"
    exit 124
  fi
  sleep 0.1
done
wait "$command_pid"
