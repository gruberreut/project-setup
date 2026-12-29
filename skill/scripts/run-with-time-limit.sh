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
stop_command() { kill -KILL -- "-$command_pid" 2>/dev/null; }
trap 'stop_command; exit 130' INT TERM HUP

# Bash counts whole seconds, so this stops up to one second late, never early.
SECONDS=0
while kill -0 "$command_pid" 2>/dev/null; do
  if [ "$SECONDS" -gt "$seconds" ]; then
    stop_command
    wait "$command_pid" 2>/dev/null # hides Bash's own "Killed" message
    exit 124
  fi
  sleep 0.1
done
wait "$command_pid" 2>/dev/null
