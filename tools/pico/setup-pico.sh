#!/usr/bin/env bash
# Installs the pinned Raspberry Pi Pico toolchain under tools/.cache/pico/ (gitignored), so the
# Pico demos and the RP2040 boot ROM build the same way here and in CI. Nothing is installed
# globally.
#
#   tools/pico/setup-pico.sh
#
# Sources (approved by the owner on 22 Nov 2026), each checked against the SHA-256 below:
#   - Arm GNU Toolchain 15.2.Rel1 (arm-none-eabi) from developer.arm.com, served from Arm's
#     armkeil.blob.core.windows.net; the hashes match Arm's published .sha256asc files.
#   - CMake 4.5.1 from Kitware's GitHub releases; the hashes match cmake-4.5.1-SHA-256.txt.
#   - pico-sdk 2.3.1 from github.com/raspberrypi/pico-sdk (no submodules: the demos don't use USB).
#   - The RP2040 boot ROM source, tag b2, from github.com/raspberrypi/pico-bootrom-rp2040, with
#     the pico-sdk commit it pins as a submodule.
#   - Raspberry Pi's Pico 3D model, Pico-R3-step.zip, from datasheets.raspberrypi.com (for
#     npm run build:pico-board).
set -euo pipefail

ARM_VERSION=15.2.rel1
CMAKE_VERSION=4.5.1
SDK_TAG=2.3.1
SDK_COMMIT=079c6f39023649b154152db30f1d781e884879bc
BOOTROM_TAG=b2
BOOTROM_COMMIT=ef22cd8ede5bc007f81d7f2416b48db90f313434
declare -A ARM_SHA256=(
  [aarch64]=d061559d814b205ed30c5b7c577c03317ec447ca51cd5a159d26b12a5bbeb20c
  [x86_64]=597893282ac8c6ab1a4073977f2362990184599643b4c5ee34870a8215783a16
)
declare -A CMAKE_SHA256=(
  [aarch64]=3bec208f11ed96c173032eeaf97937c54dd246acefee22acd7794a6b4e70d536
  [x86_64]=83b71181fb62b4fe8f26067a9321448572e7a43bd04ff6c7f54a24c33698f16d
)

root="$(cd "$(dirname "$0")/../.." && pwd)"
home="$root/tools/.cache/pico"
downloads="$home/downloads"
mkdir -p "$downloads"

case "$(uname -m)" in
  aarch64 | arm64) arch=aarch64 ;;
  x86_64) arch=x86_64 ;;
  *) echo "No pinned toolchain for $(uname -m)" >&2; exit 1 ;;
esac

fetch() { # file url sha256
  [[ -f "$downloads/$1" ]] || curl -fsSL -A "Mozilla/5.0" -o "$downloads/$1" "$2"
  echo "$3  $downloads/$1" | sha256sum -c --quiet -
}

arm="arm-gnu-toolchain-$ARM_VERSION-$arch-arm-none-eabi"
if [[ ! -x "$home/arm/bin/arm-none-eabi-gcc" ]]; then
  fetch "$arm.tar.xz" \
    "https://developer.arm.com/-/media/Files/downloads/gnu/$ARM_VERSION/binrel/$arm.tar.xz" \
    "${ARM_SHA256[$arch]}"
  rm -rf "$home/arm" && mkdir -p "$home/arm"
  tar -xf "$downloads/$arm.tar.xz" -C "$home/arm" --strip-components=1
fi

cm="cmake-$CMAKE_VERSION-linux-$arch"
if [[ ! -x "$home/cmake/bin/cmake" ]]; then
  fetch "$cm.tar.gz" \
    "https://github.com/Kitware/CMake/releases/download/v$CMAKE_VERSION/$cm.tar.gz" \
    "${CMAKE_SHA256[$arch]}"
  rm -rf "$home/cmake" && mkdir -p "$home/cmake"
  tar -xzf "$downloads/$cm.tar.gz" -C "$home/cmake" --strip-components=1
fi

checkout() { # dir url tag commit
  [[ -d "$home/$1" ]] || git clone -q -c advice.detachedHead=false --depth 1 --branch "$3" "$2" "$home/$1"
  [[ "$(git -C "$home/$1" rev-parse HEAD)" == "$4" ]] || { echo "$1 is not at $4" >&2; exit 1; }
}
checkout pico-sdk https://github.com/raspberrypi/pico-sdk.git "$SDK_TAG" "$SDK_COMMIT"
checkout pico-bootrom https://github.com/raspberrypi/pico-bootrom-rp2040.git "$BOOTROM_TAG" "$BOOTROM_COMMIT"
git -C "$home/pico-bootrom" submodule update --init --depth 1 pico_sdk >/dev/null

STEP_ZIP=RP-008311-DS-1-Pico-R3-step.zip
if [[ ! -f "$home/x/step/Pico-R3.step" ]]; then
  fetch "$STEP_ZIP" "https://datasheets.raspberrypi.com/pico/Pico-R3-step.zip" \
    4008e557bd80d75119872d10460d9f30f2e0faf210606d058bbe78cd6598c931
  mkdir -p "$home/x/step"
  python3 -I -c 'import sys, zipfile; zipfile.ZipFile(sys.argv[1]).extract("Pico-R3.step", sys.argv[2])' \
    "$downloads/$STEP_ZIP" "$home/x/step"
fi

"$home/arm/bin/arm-none-eabi-gcc" --version | head -1
"$home/cmake/bin/cmake" --version | head -1
echo "pico-sdk $SDK_TAG, boot ROM $BOOTROM_TAG"
