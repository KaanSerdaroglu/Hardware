#!/bin/sh
# Installs scripts/guard/pre-commit as this repository's pre-commit hook, OUTSIDE the project
# folder (so the dev container cannot change the installed copy). Run it on your Mac, from the
# project folder, after reading scripts/guard/pre-commit. Run it again after the guard changes:
# it shows the difference before replacing the installed copy.
#
#   scripts/install-commit-guard.sh           install or update
#   scripts/install-commit-guard.sh --check   compare the installed hook and core.hooksPath
set -eu

if [ -f /.dockerenv ] || [ -n "${REMOTE_CONTAINERS:-}" ] || [ -n "${DEVCONTAINER:-}" ]; then
  echo "Run this on your Mac, not inside the dev container: the hook must live outside it." >&2
  exit 1
fi
root=$(git rev-parse --show-toplevel)
source="$root/scripts/guard/pre-commit"
dest="${XDG_CONFIG_HOME:-$HOME/.config}/hardware-explorer/git-hooks"
hash() { if command -v shasum >/dev/null; then shasum -a 256 "$1"; else sha256sum "$1"; fi | cut -d' ' -f1; }

if [ "${1:-}" = "--check" ]; then
  echo "core.hooksPath: $(git config --get core.hooksPath || echo '(not set)')"
  echo "expected:       $dest"
  if [ -f "$dest/pre-commit" ]; then
    echo "installed hook: $(hash "$dest/pre-commit")"
    echo "repository:     $(hash "$source")"
  else
    echo "installed hook: missing"
  fi
  exit 0
fi

if [ -f "$dest/pre-commit" ] && ! cmp -s "$source" "$dest/pre-commit"; then
  echo "The repository's guard differs from the installed one:"
  diff -u "$dest/pre-commit" "$source" || true
  printf 'Install this version? Type "yes": '
  read -r answer
  [ "$answer" = "yes" ] || { echo "Not changed."; exit 1; }
fi
mkdir -p "$dest"
cp "$source" "$dest/pre-commit"
chmod 755 "$dest/pre-commit"
git config core.hooksPath "$dest"
echo "Installed $dest/pre-commit ($(hash "$dest/pre-commit"))."
echo "core.hooksPath = $(git config --get core.hooksPath)"
