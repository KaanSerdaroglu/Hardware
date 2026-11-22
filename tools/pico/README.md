# The Raspberry Pi Pico

Everything the simulated Pico runs, and its 3D board, is built from pinned official sources.

```sh
npm run setup:pico           # once: Arm GNU Toolchain, CMake, pico-sdk, the boot ROM source, the STEP model
npm run build:pico-sketches  # boot ROM + demos → public/sketches/pico/, content/pico/sketches/manifest.json
npm run build:pico-board     # STEP model → public/models/raspberry-pi-pico.glb, content/boards/raspberry-pi-pico/board.json
```

Both builds take `-- --check`, which rebuilds and compares with the committed files (CI runs it).

## Sources

Approved by the owner on 22 Nov 2026; `setup-pico.sh` checks every download against its SHA-256.

| What                        | From                                                                                           |
| --------------------------- | ---------------------------------------------------------------------------------------------- |
| Arm GNU Toolchain 15.2.Rel1 | developer.arm.com (served from armkeil.blob.core.windows.net); hashes match Arm's `.sha256asc` |
| CMake 4.5.1                 | github.com/Kitware/CMake releases; hashes match Kitware's list                                 |
| pico-sdk 2.3.1              | github.com/raspberrypi/pico-sdk (no submodules)                                                |
| RP2040 boot ROM, tag b2     | github.com/raspberrypi/pico-bootrom-rp2040, with its pinned pico-sdk                           |
| Pico 3D model (STEP)        | datasheets.raspberrypi.com/pico/Pico-R3-step.zip                                               |

## The boot ROM

rp2040js has no boot ROM, and pico-sdk programs call into it. `build-pico-sketches.ts` builds
Raspberry Pi's source with two documented changes (`bootrom/`):

- `leave-out-float.patch` builds `no-float.S` instead of `mufplib.S` and `mufplib-double.S`, which
  are licensed only for use on an RP2040 device. Every float and double entry of the ROM's tables
  leads to a stub that executes `bkpt 0xf1`, which the simulator reports.
- The same patch adds a `.type … %function` line that today's linker needs for the assembly
  thunk the C code calls.

It is built as Debug (as the chip's ROM was) with `CMAKE_C_STANDARD=11`, since GCC 15 defaults
to C23. The demos use pico-sdk's compiler floating point, so they never call the missing routines.
See `docs/simulation-differences.md` for what this and the rest of the simulation change.

## The demos

`content/pico/sketches/<id>/` holds each demo's C source (and `.pio` program) and `meta.json`.
They build as one CMake project with `-Og -g -gdwarf-4`; the app's own ELF readers
(`app/lib/compile/elf.ts`) write the Intel HEX and line table, so no picotool is needed.

## The 3D board

`build-pico-board.ts` reads Raspberry Pi's STEP model with occt-import-js (a development tool,
not shipped), matches each solid to its reference designator from the official BOM, and writes one
mesh per part. The pins are the schematic's J0 (40 pins) and J2 (3 debug pins), at the hole centres
measured in the model. Nets are only those the schematic and datasheet text state.
