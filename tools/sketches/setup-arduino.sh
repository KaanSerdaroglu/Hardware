#!/usr/bin/env bash
# Installs the pinned Arduino toolchain under tools/.cache/arduino/ (gitignored), so the demo
# sketches can be compiled the same way here and in CI. Nothing is installed globally.
#
#   tools/sketches/setup-arduino.sh
#
# Sources (approved by the owner on 21 Nov 2026):
#   - arduino-cli from Arduino's GitHub releases (github.com/arduino/arduino-cli), checked against
#     the SHA-256 values below, which match the release's own checksums file.
#   - the arduino:avr core and the avr-gcc toolchain it pins, which arduino-cli downloads from
#     downloads.arduino.cc and checks against Arduino's signed package index.
set -euo pipefail

CLI_VERSION=1.5.1
CORE=arduino:avr@1.8.8
declare -A SHA256=(
  [Linux_64bit]=28a8e119c498a25607821c36cb2dc49e8463941b261a0d99091baa7bc692dd2b
  [Linux_ARM64]=1e69e077479f300614d4551334e0a33f08ee40b04315d83b8e7e0e94f0d0ee62
)

root="$(cd "$(dirname "$0")/../.." && pwd)"
home="$root/tools/.cache/arduino"
mkdir -p "$home/bin" "$home/downloads"

case "$(uname -s)-$(uname -m)" in
  Linux-x86_64) platform=Linux_64bit ;;
  Linux-aarch64 | Linux-arm64) platform=Linux_ARM64 ;;
  *) echo "No pinned arduino-cli build for $(uname -s) $(uname -m)" >&2; exit 1 ;;
esac

cli="$home/bin/arduino-cli"
if [[ ! -x "$cli" ]] || ! "$cli" version | grep -q "Version: $CLI_VERSION"; then
  archive="$home/downloads/arduino-cli_${CLI_VERSION}_${platform}.tar.gz"
  curl -fsSL -o "$archive" \
    "https://github.com/arduino/arduino-cli/releases/download/v${CLI_VERSION}/arduino-cli_${CLI_VERSION}_${platform}.tar.gz"
  echo "${SHA256[$platform]}  $archive" | sha256sum -c -
  tar -xzf "$archive" -C "$home/bin" arduino-cli
fi

# Keep every arduino-cli directory inside the cache folder.
export ARDUINO_DIRECTORIES_DATA="$home/data"
export ARDUINO_DIRECTORIES_DOWNLOADS="$home/staging"
export ARDUINO_DIRECTORIES_USER="$home/user"
export ARDUINO_UPDATER_ENABLE_NOTIFICATION=false

"$cli" core update-index
"$cli" core install "$CORE"
"$cli" core list
