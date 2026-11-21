#!/usr/bin/env bash
# Starts Claude Code with your personal skills from the host (mounted read-only).
# Skills in a directory passed with --add-dir load from its .claude/skills folder.
set -euo pipefail
args=()
if [ -d /home/node/host-claude/.claude/skills ]; then
  args+=(--add-dir /home/node/host-claude)
fi
exec claude "${args[@]}" "$@"
