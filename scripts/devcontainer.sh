#!/usr/bin/env bash
# Hardware Explorer dev container, without needing an editor. Runs on your Mac (needs Docker).
#
#   ./scripts/devcontainer.sh build       Build the image
#   ./scripts/devcontainer.sh up          Start the container and its firewall
#   ./scripts/devcontainer.sh shell       Open a terminal inside it
#   ./scripts/devcontainer.sh claude      Start Claude Code (asks before acting)
#   ./scripts/devcontainer.sh auto        Start Claude Code in auto mode
#   ./scripts/devcontainer.sh yolo        Start Claude Code with all permission prompts off
#   ./scripts/devcontainer.sh codex       Start OpenAI's Codex CLI ('codex login' to sign in)
#   ./scripts/devcontainer.sh teleport [session-id]   Pull a claude.ai cloud session into the container
#   ./scripts/devcontainer.sh firewall ["host1 host2"]
#                                         Re-run the firewall; extra hosts stay open until the next run
#   ./scripts/devcontainer.sh status | stop | remove
#   ./scripts/devcontainer.sh reset-login Delete the container's Claude login and history volume
#
# Only this project folder is mounted (at /workspace), plus your ~/.claude/skills read-only.
# Claude Code's login and history live in a Docker volume, not in your host ~/.claude.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
IMAGE="hardware-explorer-dev"
NAME="hardware-explorer-dev"
CLAUDE_VOLUME="hardware-explorer-claude"
CODEX_VOLUME="hardware-explorer-codex"
NODE_MODULES_VOLUME="hardware-explorer-node-modules"
HISTORY_VOLUME="hardware-explorer-history"
HOST_SKILLS="${HOME}/.claude/skills"

die() { printf 'devcontainer: %s\n' "$*" >&2; exit 1; }

# Already inside the container (DEVCONTAINER is set by the image): run the Claude commands
# directly instead of going through Docker, which only exists on the host.
if [ "${DEVCONTAINER:-}" = "true" ]; then
  cmd="${1:-help}"
  shift || true
  case "$cmd" in
    claude) exec claude-dev "$@" ;;
    auto) exec claude-dev --permission-mode auto "$@" ;;
    yolo) exec claude-dev --permission-mode bypassPermissions "$@" ;;
    teleport) exec claude-dev --teleport "$@" ;;
    codex)
      if [ "${1:-}" = login ]; then shift; exec codex-login "$@"; fi
      exec codex "$@" ;;
    firewall)
      [ $# -eq 0 ] || die "extra hosts can only be allowed from your Mac's terminal"
      exec sudo /usr/local/bin/init-firewall.sh ;;
    *) die "you're already inside the container; run '$cmd' from your Mac's terminal instead" ;;
  esac
fi

command -v docker >/dev/null 2>&1 || die "Docker is not installed or not on PATH. Install Docker Desktop first."
docker info >/dev/null 2>&1 || die "Docker is not running. Start Docker Desktop and try again."

# 'docker container inspect', not 'docker inspect': the image has the same name as the container,
# and plain 'docker inspect' would match the image.
running() { [ "$(docker container inspect -f '{{.State.Running}}' "$NAME" 2>/dev/null || true)" = "true" ]; }
exists() { docker container inspect "$NAME" >/dev/null 2>&1; }

# The image's Chromium must match the project's Playwright version (from package-lock.json).
playwright_version() {
  awk '/"node_modules\/@playwright\/test": \{/ { f = 1 } f && /"version":/ { gsub(/[",]/, "", $2); print $2; exit }' \
    "$ROOT/package-lock.json"
}

build() {
  local pw
  pw="$(playwright_version)"
  [ -n "$pw" ] || die "could not read the @playwright/test version from package-lock.json"
  docker build \
    ${CLAUDE_CODE_VERSION:+--build-arg "CLAUDE_CODE_VERSION=$CLAUDE_CODE_VERSION"} \
    ${CODEX_VERSION:+--build-arg "CODEX_VERSION=$CODEX_VERSION"} \
    --build-arg "PLAYWRIGHT_VERSION=$pw" \
    --build-arg "TZ=${TZ:-Europe/London}" \
    -t "$IMAGE" "$ROOT/.devcontainer"
}

up() {
  docker image inspect "$IMAGE" >/dev/null 2>&1 || build
  mkdir -p "$HOST_SKILLS"
  if exists && ! running; then
    docker start "$NAME" >/dev/null
  elif ! exists; then
    docker run -d --name "$NAME" \
      --cap-add=NET_ADMIN --cap-add=NET_RAW \
      --shm-size=1g \
      -p 127.0.0.1:5173:5173 -p 127.0.0.1:4173:4173 -p 127.0.0.1:1455:1455 \
      --hostname hardware-explorer \
      -v "$ROOT:/workspace" \
      -v "$HOST_SKILLS:/home/node/host-claude/.claude/skills:ro" \
      -v "$CLAUDE_VOLUME:/home/node/.claude" \
      -v "$CODEX_VOLUME:/home/node/.codex" \
      -v "$NODE_MODULES_VOLUME:/workspace/node_modules" \
      -v "$HISTORY_VOLUME:/commandhistory" \
      -e CLAUDE_CONFIG_DIR=/home/node/.claude \
      -w /workspace \
      "$IMAGE" >/dev/null
  fi
  # New volumes are created by root; hand them to the container user.
  docker exec -u root "$NAME" chown node:node /home/node/.claude /home/node/.codex /workspace/node_modules /commandhistory
  firewall
  printf 'Container is up. Next: %s shell   (or: claude, auto, yolo, teleport, codex)\n' "$0"
}

# Optional argument: extra hosts to allow until the firewall is next re-run, e.g. "example.org".
firewall() {
  docker exec -u root -e "EXTRA_ALLOWED_DOMAINS=${1:-}" "$NAME" /usr/local/bin/init-firewall.sh
}

ensure_up() { running || up; }

in_container() {
  ensure_up
  local tty=(-i)
  [ -t 0 ] && [ -t 1 ] && tty=(-it)
  docker exec "${tty[@]}" -u node -w /workspace "$NAME" "$@"
}

cmd="${1:-help}"
shift || true
case "$cmd" in
  build) build ;;
  up) up ;;
  # Not a login shell: Debian's /etc/profile would reset PATH and hide the npm global bin folder.
  shell) in_container bash ;;
  claude) in_container claude-dev "$@" ;;
  auto) in_container claude-dev --permission-mode auto "$@" ;;
  yolo) in_container claude-dev --permission-mode bypassPermissions "$@" ;;
  teleport) in_container claude-dev --teleport "$@" ;;
  codex)
    if [ "${1:-}" = login ]; then
      # The browser sign-in returns to 127.0.0.1:1455 on the Mac, which must be published into the
      # container (containers made before this was added aren't).
      ensure_up
      docker port "$NAME" 1455 >/dev/null 2>&1 ||
        die "this container predates the Codex sign-in port; run '$0 remove' then '$0 up' (logins are kept)"
      shift
      in_container codex-login "$@"
    else
      in_container codex "$@"
    fi ;;
  firewall) ensure_up; firewall "${1:-}" ;;
  status) docker ps -a --filter "name=^${NAME}$" ;;
  stop) docker stop "$NAME" >/dev/null && echo "Stopped." ;;
  remove) docker rm -f "$NAME" >/dev/null && echo "Removed the container (volumes kept)." ;;
  reset-login)
    exists && docker rm -f "$NAME" >/dev/null
    docker volume rm "$CLAUDE_VOLUME" && echo "Deleted the container's Claude login, settings and history." ;;
  help | -h | --help) sed -n '2,18p' "$0" | sed 's/^# \{0,1\}//' ;;
  *) die "unknown command '$cmd' (try: $0 help)" ;;
esac
