#!/usr/bin/env bash
# Builds the compiler that runs in the browser: avr-gcc 7.3.0's C++ compiler proper (cc1plus)
# and Atmel's binutils 2.26 assembler and linker (as, ld), compiled to WebAssembly with a pinned
# Emscripten. They are the same sources, patches and configure options as the avr-gcc
# 7.3.0-atmel3.6.1-arduino7 that arduino-cli uses for the demos, so the browser builds the same
# bytes. See tools/compiler/README.md.
#
#   tools/compiler/build.sh           # build and write public/compiler/{cc1plus,as,ld}.{js,wasm}
#   tools/compiler/build.sh --check   # build from scratch elsewhere and compare with the committed files
#
# Needs: the Debian build tools in the dev container image, and tools/sketches/setup-arduino.sh
# (GCC's configure probes the pinned avr-as for the assembler features it may use).
# Downloads (approved by the owner on 22 Nov 2026), each checked against the SHA-256 below:
#   - GCC 7.3.0, GMP 5.0.2, MPFR 3.1.0 and MPC 1.0.3 from ftp.gnu.org, also checked against
#     their GNU signatures with GNU's keyring.
#   - avr-binutils.tar.bz2 (Atmel AVR toolchain 3.6.1) from downloads.arduino.cc.
#   - Arduino's toolchain-avr build scripts and patches, tag 7.3.0-atmel3.6.1-arduino7, from GitHub.
#   - emsdk 6.0.13 from github.com/emscripten-core/emsdk, which downloads its own pinned
#     binaries from storage.googleapis.com/webassembly.
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
cache="$root/tools/.cache/compiler"
downloads="$cache/downloads"
emsdk_dir="$cache/emsdk"
EMSDK_VERSION=6.0.13
EMSDK_COMMIT=35659964bc2762fffec0d257997fb61475f765b7
TOOLCHAIN_TAG=7.3.0-atmel3.6.1-arduino7

# A fixed work folder: GCC records its configure command line (with these paths) in cc1plus, so
# the same path everywhere keeps the build reproducible. It is outside the project folder
# because the dev container's project mount is slow for builds and unreliable for file locks.
work=/tmp/hardware-explorer-compiler
check=false
[[ "${1:-}" == "--check" ]] && check=true
out="$root/public/compiler"
$check && out="$work/check-out"

declare -A URL=(
  [gcc-7.3.0.tar.xz]=https://ftp.gnu.org/gnu/gcc/gcc-7.3.0/gcc-7.3.0.tar.xz
  [gmp-5.0.2.tar.bz2]=https://ftp.gnu.org/gnu/gmp/gmp-5.0.2.tar.bz2
  [mpfr-3.1.0.tar.bz2]=https://ftp.gnu.org/gnu/mpfr/mpfr-3.1.0.tar.bz2
  [mpc-1.0.3.tar.gz]=https://ftp.gnu.org/gnu/mpc/mpc-1.0.3.tar.gz
  [gnu-keyring.gpg]=https://ftp.gnu.org/gnu/gnu-keyring.gpg
  [avr-binutils.tar.bz2]=https://downloads.arduino.cc/tools/opensource/Atmel-AVR-GNU-Toolchain/3.6.1/avr-binutils.tar.bz2
  [toolchain-avr.tar.gz]=https://codeload.github.com/arduino/toolchain-avr/tar.gz/refs/tags/$TOOLCHAIN_TAG
)
declare -A SHA256=(
  [gcc-7.3.0.tar.xz]=832ca6ae04636adbb430e865a1451adf6979ab44ca1c8374f61fba65645ce15c
  [gmp-5.0.2.tar.bz2]=dbc2db76fdd4e99f85d5e35aa378ed62c283e0d586b91bd8703aff75a7804c28
  [mpfr-3.1.0.tar.bz2]=74a7bbbad168dd1cc414f1c9210b8fc16ccfc8e422d34b3371a8978e31eab680
  [mpc-1.0.3.tar.gz]=617decc6ea09889fb08ede330917a00b16809b8db88c29c31bfbb49cbf88ecc3
  [gnu-keyring.gpg]=8013de59880f7a59f53b6bd207f4d2a408d67b84a82fa9cba1dbbf443428e2db
  [avr-binutils.tar.bz2]=7f2ee50c3867ca13be47aee7925c4c9182b15cb5fe6ace23849ee9005081a340
  [toolchain-avr.tar.gz]=7d9e539ceb40c214a7d4a677e5140eb20854e330a8fce6d5b1b0605ba9144ed8
)
SIGNED=(gcc-7.3.0.tar.xz gmp-5.0.2.tar.bz2 mpfr-3.1.0.tar.bz2 mpc-1.0.3.tar.gz)

log() { printf '\n== %s\n' "$*"; }

arduino_bin="$root/tools/.cache/arduino/data/packages/arduino/tools/avr-gcc/$TOOLCHAIN_TAG/bin"
[[ -x "$arduino_bin/avr-as" ]] || { echo "Run tools/sketches/setup-arduino.sh first." >&2; exit 1; }
for tool in gcc g++ make flex bison m4 makeinfo xz bzip2 patch gpgv; do
  command -v "$tool" >/dev/null || { echo "$tool is missing (see .devcontainer/Dockerfile)." >&2; exit 1; }
done

log "Sources"
mkdir -p "$downloads"
for f in "${!URL[@]}"; do
  [[ -f "$downloads/$f" ]] || curl -fsSL -o "$downloads/$f" "${URL[$f]}"
  echo "${SHA256[$f]}  $downloads/$f" | sha256sum -c --quiet -
done
for f in "${SIGNED[@]}"; do
  [[ -f "$downloads/$f.sig" ]] || curl -fsSL -o "$downloads/$f.sig" "${URL[$f]}.sig"
  gpgv --keyring "$downloads/gnu-keyring.gpg" "$downloads/$f.sig" "$downloads/$f" 2>&1 | grep -q 'Good signature' \
    || { echo "GNU signature check failed for $f" >&2; exit 1; }
done

log "Emscripten $EMSDK_VERSION"
if [[ ! -d "$emsdk_dir" ]]; then
  git clone -q --depth 1 --branch "$EMSDK_VERSION" https://github.com/emscripten-core/emsdk.git "$emsdk_dir"
fi
[[ "$(git -C "$emsdk_dir" rev-parse HEAD)" == "$EMSDK_COMMIT" ]] || { echo "emsdk is not at $EMSDK_COMMIT" >&2; exit 1; }
"$emsdk_dir/emsdk" install "$EMSDK_VERSION" >/dev/null
"$emsdk_dir/emsdk" activate "$EMSDK_VERSION" >/dev/null
# shellcheck disable=SC1091
source "$emsdk_dir/emsdk_env.sh" >/dev/null 2>&1
export EM_CACHE="$work/em-cache"
mkdir -p "$EM_CACHE"
emcc --version | head -1

$check && rm -rf "$work/src" "$work/build" "$work/prefix"
src="$work/src"
build="$work/build"
prefix="$work/prefix"
mkdir -p "$src" "$build" "$prefix"

log "Unpacking and applying Arduino's patches"
if [[ ! -f "$src/.unpacked" ]]; then
  for f in gcc-7.3.0.tar.xz gmp-5.0.2.tar.bz2 mpfr-3.1.0.tar.bz2 mpc-1.0.3.tar.gz avr-binutils.tar.bz2 toolchain-avr.tar.gz; do
    tar -xf "$downloads/$f" -C "$src"
  done
  scripts="$src/toolchain-avr-$TOOLCHAIN_TAG"
  # As gcc.build.bash and binutils.build.bash in toolchain-avr do.
  patch -d "$src/gcc-7.3.0" -p1 -s < "$scripts/avr-gcc-patches/atmel-patches-gcc.7.3.0-arduino2.patch"
  for p in "$scripts"/binutils-patches/*.patch; do patch -d "$src/binutils" -p1 -s < "$p"; done
  for p in "$root"/tools/compiler/patches/*.patch; do
    [[ -e "$p" ]] && patch -d "$src" -p1 -s < "$p"
  done
  touch "$src/.unpacked"
fi

# GCC and binutils are old C and C++; today's clang refuses some of it unless told otherwise.
# -ffile-prefix-map keeps the work folder out of __FILE__ (GCC's internal error messages).
CWARN="-Wno-error=implicit-function-declaration -Wno-error=implicit-int -Wno-error=incompatible-function-pointer-types -Wno-error=int-conversion"
HOST_CFLAGS="-w -O2 -g0 -ffile-prefix-map=$work=. $CWARN"
HOST_CXXFLAGS="-w -O2 -g0 -ffile-prefix-map=$work=. -std=gnu++14 -Wno-register"
BUILD=aarch64-unknown-linux-gnu
[[ "$(uname -m)" == x86_64 ]] && BUILD=x86_64-pc-linux-gnu
# config.sub in these releases predates wasm32; a 32-bit little-endian Linux host has the same
# type sizes and byte order, and Emscripten provides the Linux C library interface.
HOST=i686-pc-linux-gnu
# Emscripten declares psignal, but the link test in libiberty's configure misses it.
export ac_cv_func_psignal=yes

log "GMP, MPFR and MPC"
lib() {
  local name=$1; shift
  [[ -f "$prefix/lib/lib${name%%-*}.a" ]] && return
  mkdir -p "$build/$name"
  (cd "$build/$name" && emconfigure "$src/$name/configure" --host=none --build=$BUILD --prefix="$prefix" \
     --disable-shared --enable-static "$@" CFLAGS="-O2 -ffile-prefix-map=$work=." CC_FOR_BUILD=gcc >configure.log 2>&1 \
   && emmake make -j"$(nproc)" >make.log 2>&1 && emmake make install >install.log 2>&1)
}
lib gmp-5.0.2
lib mpfr-3.1.0 --with-gmp="$prefix"
lib mpc-1.0.3 --with-gmp="$prefix" --with-mpfr="$prefix"

# The browser runs each tool once per compile in a Web Worker, from an ES module.
LINK_COMMON="-O2 -sMODULARIZE -sEXPORT_ES6 -sENVIRONMENT=worker,node -sINVOKE_RUN=0 -sEXIT_RUNTIME=0 -sALLOW_MEMORY_GROWTH -sFORCE_FILESYSTEM -sEXPORTED_RUNTIME_METHODS=FS,callMain"

log "cc1plus (GCC 7.3.0 for avr)"
gcc_build="$build/gcc"
if [[ ! -f "$gcc_build/gcc/cc1plus.wasm" ]]; then
  mkdir -p "$gcc_build"
  if [[ ! -f "$gcc_build/Makefile" ]]; then
    # Arduino's configure options (gcc.build.bash), plus what a WebAssembly host needs.
    (cd "$gcc_build" && CC=emcc CXX=em++ AR=emar RANLIB=emranlib CC_FOR_BUILD=gcc CXX_FOR_BUILD=g++ \
      CFLAGS="$HOST_CFLAGS" CXXFLAGS="$HOST_CXXFLAGS" \
      "$src/gcc-7.3.0/configure" --build=$BUILD --host=$HOST --target=avr --prefix=/opt/avr \
        --enable-fixed-point --enable-languages=c,c++ --disable-nls --disable-libssp --disable-libada \
        --disable-shared --with-avrlibc=yes --with-dwarf2 --disable-doc \
        --with-gmp="$prefix" --with-mpfr="$prefix" --with-mpc="$prefix" --disable-plugin --without-isl \
        >configure.log 2>&1)
  fi
  # GCC's configure asks the assembler which debug and frame directives it supports; it must
  # see the same avr-as the native toolchain was configured with, or the output differs.
  export gcc_cv_as="$arduino_bin/avr-as" gcc_cv_ld="$arduino_bin/avr-ld" gcc_cv_nm="$arduino_bin/avr-nm" \
    gcc_cv_objdump="$arduino_bin/avr-objdump" gcc_cv_readelf="$arduino_bin/avr-readelf"
  (cd "$gcc_build" && make -j"$(nproc)" all-build all-libiberty all-libcpp all-libdecnumber all-libbacktrace all-zlib configure-gcc >make-libs.log 2>&1)
  mkdir -p "$gcc_build/gcc/build"
  # The generator programs run here during the build, so they are compiled natively.
  (cd "$gcc_build/gcc" && make -j"$(nproc)" cc1plus \
     CC_FOR_BUILD=gcc CXX_FOR_BUILD=g++ CFLAGS_FOR_BUILD="-O2 -w" CXXFLAGS_FOR_BUILD="-O2 -w -std=gnu++11" LDFLAGS_FOR_BUILD= \
     LDFLAGS="$LINK_COMMON -sSTACK_SIZE=8MB -sINITIAL_MEMORY=64MB -sEXPORT_NAME=createCc1plus" >make-cc1plus.log 2>&1) \
    || { tail -30 "$gcc_build/gcc/make-cc1plus.log"; exit 1; }
fi

log "as and ld (binutils 2.26 for avr)"
bu_build="$build/binutils"
if [[ ! -f "$bu_build/ld/ld-new.wasm" ]]; then
  mkdir -p "$bu_build"
  if [[ ! -f "$bu_build/Makefile" ]]; then
    # Arduino's configure options (binutils.build.bash), plus what a WebAssembly host needs.
    (cd "$bu_build" && CC=emcc CXX=em++ AR=emar RANLIB=emranlib CC_FOR_BUILD=gcc \
      CFLAGS="$HOST_CFLAGS" CXXFLAGS="$HOST_CXXFLAGS" \
      "$src/binutils/configure" --build=$BUILD --host=$HOST --target=avr --prefix=/opt/avr \
        --disable-nls --disable-doc --disable-werror --disable-libdecnumber --disable-gdb \
        --disable-readline --disable-sim --disable-plugins --disable-gold >configure.log 2>&1)
  fi
  # BFD fills unused slots of its target tables with generic functions cast to other types
  # (bfd_true, bfd_false). WebAssembly checks every indirect call's type, so these two tools
  # are linked with Emscripten's emulation of such casts.
  bu_link="$LINK_COMMON -sEMULATE_FUNCTION_POINTER_CASTS -sSTACK_SIZE=1MB"
  # Libraries and sub-configures first, so configure's link tests don't see the module flags.
  (cd "$bu_build" && make -j"$(nproc)" all-libiberty all-zlib all-intl all-bfd all-opcodes configure-gas configure-ld >make-libs.log 2>&1) \
    || { tail -30 "$bu_build/make-libs.log"; exit 1; }
  (cd "$bu_build" && make -j"$(nproc)" all-gas LDFLAGS="$bu_link -sEXPORT_NAME=createAs" >make-gas.log 2>&1) \
    || { tail -30 "$bu_build/make-gas.log"; exit 1; }
  # ld's script generation runs make again inside ld/, which races under a high -j.
  (cd "$bu_build" && make -j4 all-ld LDFLAGS="$bu_link -sEXPORT_NAME=createLd" >make-ld.log 2>&1) \
    || { tail -30 "$bu_build/make-ld.log"; exit 1; }
fi

log "Writing $out"
mkdir -p "$out"
cp "$gcc_build/gcc/cc1plus" "$out/cc1plus.js"
cp "$gcc_build/gcc/cc1plus.wasm" "$out/cc1plus.wasm"
cp "$bu_build/gas/as-new" "$out/as.js"
cp "$bu_build/gas/as-new.wasm" "$out/as.wasm"
cp "$bu_build/ld/ld-new" "$out/ld.js"
cp "$bu_build/ld/ld-new.wasm" "$out/ld.wasm"
# The licences the tools are distributed under, from their own sources, for the licences page.
mkdir -p "$out/licences"
cp "$src/gcc-7.3.0/COPYING3" "$out/licences/GPL-3.0.txt"
cp "$src/gcc-7.3.0/COPYING.RUNTIME" "$out/licences/GCC-runtime-exception-3.1.txt"
cp "$src/gcc-7.3.0/COPYING.LIB" "$out/licences/LGPL-2.1.txt"
cp "$src/mpfr-3.1.0/COPYING.LESSER" "$out/licences/LGPL-3.0.txt"
cp "$EMSDK/upstream/emscripten/LICENSE" "$out/licences/emscripten-LICENSE.txt"
ls -l "$out"

if $check; then
  status=0
  for f in cc1plus.js cc1plus.wasm as.js as.wasm ld.js ld.wasm; do
    if cmp -s "$out/$f" "$root/public/compiler/$f"; then echo "$f matches"; else echo "$f DIFFERS"; status=1; fi
  done
  exit $status
fi
echo "Done. Now run: npm run build:compiler-sysroot"
