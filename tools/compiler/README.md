# The in-browser compiler

The Code tab compiles a learner's sketch in the browser with the same compiler the demos are
built with: avr-gcc 7.3.0-atmel3.6.1-arduino7, the version arduino-cli installs for the
`arduino:avr` 1.8.8 core. The tests require every demo compiled in the browser to be
byte-identical to its committed `.hex` file.

## What is in `public/compiler/`

| File                         | What it is                                                                           | Made by                          |
| ---------------------------- | ------------------------------------------------------------------------------------ | -------------------------------- |
| `cc1plus.js`, `cc1plus.wasm` | GCC's C++ compiler proper (C++ to AVR assembly)                                      | `npm run build:compiler`         |
| `as.js`, `as.wasm`           | GNU assembler for the AVR                                                            | `npm run build:compiler`         |
| `ld.js`, `ld.wasm`           | GNU linker for the AVR                                                               | `npm run build:compiler`         |
| `licences/*.txt`             | The licences above, copied from their sources                                        | `npm run build:compiler`         |
| `sysroot.bin`                | Headers, avr-libc, libgcc, linker scripts, Arduino's core and libraries, precompiled | `npm run build:compiler-sysroot` |
| `manifest.json`              | Where each file sits in `sysroot.bin`, the libraries, every file's SHA-256           | `npm run build:compiler-sysroot` |
| `licences.json`              | What the compiler is made of, for the licences page                                  | `npm run build:compiler-sysroot` |

The browser downloads these on the first compile (about 18 MB; cc1plus is most of it), checks
each against the manifest's SHA-256 and runs the tools in a Web Worker
(`app/lib/compile/`). The service worker (`public/sw.js`) then keeps them for offline use.

There is no driver (`avr-g++`) in the browser: `app/lib/compile/toolchain.ts` runs cc1plus, as and
ld with the arguments the driver passes them, recorded from `avr-g++ -###` for an Uno build
with the demos' flags (`-Og -fno-lto`). It turns the `.ino` into C++ the way the Arduino tools do
(`app/lib/compile/sketch.ts`), and converts the linker's ELF file to Intel HEX and reads its
DWARF line table itself (`app/lib/compile/elf.ts`), matching `avr-objcopy -O ihex -R .eeprom`
and `avr-objdump --dwarf=decodedline`.

## Building it

```sh
npm run setup:arduino            # once: the pinned native toolchain (GCC's configure probes its avr-as)
npm run build:compiler           # tools/compiler/build.sh: about 6 minutes on 18 cores
npm run build:compiler-sysroot   # a few seconds
npm test -- tests/unit/compile   # every demo, compiled with the WebAssembly tools, must match
```

`-- --check` on either build compares a fresh build with the committed files; the Compiler
workflow in CI runs both when the compiler changes.

The build needs the Debian packages added to `.devcontainer/Dockerfile` for Phase 10
(build-essential, flex, bison, m4, texinfo, xz-utils, bzip2, patch, file). It works in
`/tmp/hardware-explorer-compiler`: a fixed path keeps the output reproducible (GCC records its
configure line), and the container's project mount is slow for builds and unreliable for the
file locks Emscripten's cache uses.

## Sources

Downloaded by `build.sh`, each checked against the SHA-256 in the script (approved by the owner
on 22 Nov 2026):

| Source                                    | From                                                                                    | Also checked                |
| ----------------------------------------- | --------------------------------------------------------------------------------------- | --------------------------- |
| GCC 7.3.0                                 | ftp.gnu.org/gnu/gcc                                                                     | GNU signature (gnu-keyring) |
| GMP 5.0.2, MPFR 3.1.0                     | ftp.gnu.org/gnu                                                                         | GNU signatures              |
| MPC 1.0.3                                 | ftp.gnu.org/gnu/mpc                                                                     | GNU signature               |
| Binutils 2.26 (Atmel AVR toolchain 3.6.1) | downloads.arduino.cc/tools/opensource/Atmel-AVR-GNU-Toolchain/3.6.1                     |                             |
| Build scripts and patches                 | github.com/arduino/toolchain-avr, tag 7.3.0-atmel3.6.1-arduino7                         |                             |
| Emscripten 6.0.13                         | github.com/emscripten-core/emsdk (its binaries from storage.googleapis.com/webassembly) | emsdk commit pinned         |

Arduino's build used MPC 0.9 from a third-party mirror (repository.timesys.com). GNU does not
host 0.9, so this build uses MPC 1.0.3 from GNU, the version GCC 7.3.0's own
`contrib/download_prerequisites` names. MPC only folds constant complex-number arithmetic, which
sketches don't use; the byte-identical demos confirm the output is unchanged.

## How it differs from Arduino's build

The same sources, the same Arduino patches (`atmel-patches-gcc.7.3.0-arduino2.patch`,
`00-binutils-data_region_length.patch`) and the same configure options as `gcc.build.bash` and
`binutils.build.bash`, plus only what a WebAssembly host needs:

- **Host triplet `i686-pc-linux-gnu`.** These releases' `config.sub` predates wasm32; a 32-bit
  little-endian Linux host has the same type sizes and byte order, and Emscripten provides the
  Linux C library interface.
- **Generator programs built natively.** GCC compiles helper programs (genattr, gengtype…) that
  run during its own build, so `CC_FOR_BUILD` is the container's gcc.
- **`gcc_cv_as` and friends point at the pinned native `avr-as`.** GCC's configure asks the
  assembler which debug and frame directives it supports; without an assembler to ask, cc1plus
  would leave out `.loc` and `.cfi` directives and the line table would be lost.
- **`ac_cv_func_psignal=yes`.** Emscripten declares `psignal`, but libiberty's link test misses
  it and its own conflicting declaration then fails to compile.
- **Warnings that today's clang makes errors** (implicit declarations, `register`) are turned
  back into warnings, and `-ffile-prefix-map` keeps the work folder out of `__FILE__`.
- **`-sEMULATE_FUNCTION_POINTER_CASTS` for as and ld.** BFD fills unused slots of its target
  tables with generic functions cast to other types (`bfd_true`, `bfd_false`); WebAssembly checks
  the type of every indirect call, so these two tools use Emscripten's emulation of such casts.
- **`--disable-plugin(s)`**, since WebAssembly cannot load shared objects, and only cc1plus, as
  and ld are built (no driver, no lto1, no target libraries: libgcc and avr-libc come from the
  pinned toolchain).

No source patches of our own were needed. If one ever is, it goes in `tools/compiler/patches/`
(applied with `patch -p1` from the source folder) with a comment saying why.

## Licences

GCC and Binutils are GPL-3.0-or-later; GMP, MPFR and MPC LGPL-3.0-or-later; libgcc has the GCC
Runtime Library Exception; avr-libc is BSD-3-Clause; Arduino's core and libraries are
LGPL-2.1-or-later; Emscripten's runtime is MIT or NCSA. The licences page lists them with their
texts and points here: this folder is the complete, corresponding source recipe for the files in
`public/compiler/`, built only from the official releases above.
