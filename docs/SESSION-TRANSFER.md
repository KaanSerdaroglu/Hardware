# Hardware Explorer: session transfer

State of the project on 21 Nov 2026, written so another assistant can continue the work. Read
this file, then `CLAUDE.md` and `docs/HANDOFF.md`.

## The project

A free, browser-based learning tool. It shows a 3D Arduino Uno whose parts and pins you can click,
then the ATmega328P's internal blocks working while real code runs, and later a Verilog logic lab.
It is a personal, open-source project. The full brief is at
https://claude.ai/artifact/CHmqcPbhHWEkQkzE4vbg9j (its **Build plan** section has each phase's
"Build" and "Done when").

Stack: React + TypeScript + Vite; Three.js via React Three Fiber + drei; zod schemas; Vitest and
Playwright. Licences: MIT for code, CC BY-SA 4.0 for `content/`.

## Rules from the owner (always apply)

- Work in the phases below, in order. After each phase, **stop** and give a short summary. Do not
  start the next phase until the owner says so.
- **Never commit or push.** The owner tests and commits.
- **Before downloading anything** (packages, datasheets, files, images), list every item and where
  it comes from, and wait for approval. Use only official sources (manufacturers, Arduino, a
  project's own maintainers). No third-party mirrors.
- **Before adding an open-source dependency**, check it: published by the official maintainers and
  pointing at the official repository; no `preinstall`/`install`/`postinstall` scripts unless
  explained; `npm audit` and `npm audit signatures` clean; read the full source of small
  packages. Prefer writing a small helper over adding a package.
- Every explanation shown to learners cites a datasheet page (`npm run check:content` enforces
  this). Facts about the board itself cite Arduino's official schematic or pinout.
- Frontend: follow the design system below. Distinctive and quiet; no generic SaaS cards, no
  all-caps labels, no decorative motion.

## Phases

| Phase | What                                                                | Status                                  |
| ----- | ------------------------------------------------------------------- | --------------------------------------- |
| 0     | Setup: repo, CI, schemas, content checker                           | Done                                    |
| 1     | Board explorer: 3D Uno, clickable parts and individual header pins  | Done                                    |
| 2     | Datasheet library, part cards and pin cards, PDF viewer             | Done and verified; owner review         |
| 3     | Ask (RAG over the project's datasheets; core feature, not optional) | **Paused until after phase 11**         |
| 4     | Chip explorer: ATmega328P blocks, registers, bits                   | **Done, awaiting owner review**         |
| 5     | Simulation: avr8js in a worker, precompiled demos                   | **Done, awaiting owner review**         |
| 6     | Live tracer: blocks light up as code runs                           | **Done, awaiting owner review**         |
| 7     | Guided tours, release 1                                             | **Done, awaiting owner review and tag** |
| 8     | Logic lab core: Verilog editor, Yosys, DigitalJS circuit, waveforms | **Done, awaiting owner review**         |
| 9     | Build-the-peripheral lessons, release 2                             | **Done, awaiting owner review and tag** |
| 10    | In-browser compiling (avr-gcc built to WebAssembly)                 | **Done, awaiting owner review**         |
| 11    | Pico (11a); FPGA view, installable app, release 3 (11b)             | **Done, awaiting review and tag**       |

## Decisions already made

- **3D board** is generated from Arduino's Eagle CAD files by `tools/build-board.ts` (no KiCad).
  Each component is drawn from its package type. The Arduino name, logo and credits are left off
  the 3D silkscreen (trademark).
- **Sketches:** a precompiled demo library (arduino-cli in CI), and since phase 10 the learner's
  own sketch compiled in the browser by the same avr-gcc, built to WebAssembly
  (`tools/compiler/`).
- **Ask (phase 3):** mandatory. RAG over the project's own datasheets only: Transformers.js
  embeddings plus keyword search, WebLLM for answers, and a passages-only fallback when WebGPU is
  missing. Part and pin cards are pre-written, never generated live.
- **Docling is out** (it needs model downloads from Hugging Face). `pdfjs-dist` is used for both
  the in-app PDF viewer and offline per-page text extraction.
- **Manufacturer datasheets** other than Microchip's ATmega328P are deferred. Parts without one
  cite the Arduino schematic. Deferred list: ATmega16U2 (Microchip); LMV358 and LP2985-33 (TI);
  NCP1117 and FDN340P (onsemi); MF-MSMF050-2, CG0603MLC-05E, CD1206-S01575 and CAY16 (Bourns);
  S2M (Diodes Inc.); BLM21PG221SN1D and CSTCE16M0V53-R0 (Murata). Any download needs approval.

## What phase 2 implemented

### Sources

- **Official CAD files.** `tools/sources/arduino-uno-rev3e/` now holds `UNO-TH_Rev3e.brd`,
  `UNO-TH_Rev3e.sch` and `LICENSE.txt` from Arduino's `A000066-cad-files.zip`
  (github.com/arduino/docs-content). Provenance and SHA-256 hashes are in `SOURCE.md` there. The
  earlier third-party mirror files (BOM, pick-and-place, photo, README) were removed.
- **Rebuilt board** (`content/boards/arduino-uno/board.json`): same 51 parts and positions,
  outline, silkscreen and chip pin names. The official file adds bottom-side production test pads
  (package `TP-SP`), which `build-board.ts` now skips, plus the vias and traces that reach them. It
  also fixes one net: fuse F1 pad 1 now joins `USBVCC` (it was unconnected before).
- **`parts.json`:** the ferrite bead's part number `BLM21PG221SN1D` came only from the third-party
  BOM, so it was replaced by the schematic's value `BLM21`.

### Datasheets

`content/datasheets/registry.json` has three documents, each with page count and SHA-256:

| id                           | Document                                                  | Licence           | Where                                                  |
| ---------------------------- | --------------------------------------------------------- | ----------------- | ------------------------------------------------------ |
| `arduino-uno-rev3-schematic` | Arduino UNO Rev3 schematic, 2 pages                       | `redistributable` | `public/datasheets/arduino-uno-rev3-schematic.pdf`     |
| `arduino-uno-rev3-pinout`    | Arduino UNO Rev3 full pinout, 5 pages                     | `redistributable` | `public/datasheets/arduino-uno-rev3-pinout.pdf`        |
| `atmega328p`                 | Microchip ATmega48A/…/328/P datasheet DS40002061B, 653 pp | `link-only`       | `tools/sources/datasheets/atmega328p.pdf` (gitignored) |

- `npm run extract:datasheets` (`tools/extract-datasheets.ts`) reads each PDF with pdfjs-dist,
  checks page count, hash and printed revision, and writes per-page text to
  `tools/.cache/datasheets/<id>.json` (not committed).
- When that cache exists, `npm run check:content` checks that every citation quote is on its cited
  page. All 164 quotes pass.
- The link for `atmega328p` is `https://docs.arduino.cc/resources/datasheets/ATmega48A-PA-88A-PA-168A-PA-328-P-DS-DS40002061B.pdf`.
  It has not been opened yet (see "What has to be done now").

### Dependency

- `pdfjs-dist` 6.5.438: Mozilla maintainers, repo mozilla/pdf.js, no install scripts.
- It brings one new optional dependency, `@napi-rs/canvas` 1.1.1: published by its own author, repo
  Brooooooklyn/canvas, no install-time scripts. It is a native renderer that pdf.js uses only in
  Node. It never reaches the browser bundle, and text extraction does not need it.
- `npm audit`: 0 vulnerabilities. 306 packages are installed (303 before); only `esbuild` has an
  install script.
- `npm audit signatures`: clean.

### Content

- **36 part cards** in `content/parts/arduino-uno/<group-id>.md`, one per group in `parts.json`.
- **30 pin cards** in `content/pins/arduino-uno/<id>.md` (new `PinCardMetaSchema` in
  `app/schemas/pin.ts`). A card lists the header pins it explains (`pins: [IOH.6, ICSP.3]`), so one
  card can cover several pins carrying the same signal (e.g. GND covers 5 pins). The board has 48
  header pins (an earlier note said 52; that was wrong), and every one is covered exactly once.
- All cards are `status: draft` until the owner checks them.
- **Card format:** YAML front matter with a `citations` list (`doc`, `page` = PDF page number,
  optional `section`, optional verbatim `quote` of at most 300 characters). The body is plain
  paragraphs, each ending with markers like `[1]` or `[1, 3]` that point into that list.
- **Content checker** (`tools/lib/validate-content.ts`) now also fails when:
  - a paragraph has no marker, a marker is out of range, or a citation is never used;
  - a quote is not on its cited page (only when the text cache exists);
  - a pin card names a pin that isn't on a header, a pin has two cards, or a header pin has none;
  - a part card's refdes don't match its group in `parts.json`.
- The part schema's refdes pattern was loosened to `^[A-Z][A-Z0-9_-]*$`, to accept real names
  like `IOL`, `L` and `RESET-EN`.

### App

- `app/components/mcu/CardBody.tsx` renders card text with citation markers and a "Sources" list
  (document title, page, section, quote).
  - Hosted (Arduino) sources open the in-app viewer.
  - The link-only Microchip datasheet opens the official PDF at `#page=N` in a new tab.
- `app/components/datasheet/DatasheetViewer.tsx` is a modal `<dialog>` loaded with `React.lazy`,
  so PDF.js isn't in the main bundle.
  - It renders the page to a canvas with a PDF.js text layer and marks the quote in gold.
  - It has previous/next page, zoom and "Open PDF" controls.
  - Escape closes only the viewer, and focus returns to the citation that opened it.
- Helpers:
  - `app/lib/citations.ts` (paragraph and marker parsing)
  - `app/lib/quoteMatch.ts` (normalisation and span matching, shared with the checker)
  - `app/lib/datasheets.ts` (registry and URLs)
  - `app/lib/pinCards.ts` (pin card loader)
- Wired into `PartCardPanel.tsx`, `PinCardPanel.tsx` and `app/routes/McuLabPage.tsx`. Styles were
  added to `app/styles.css` (citations, sources, viewer, text layer).

### Tests

- `npm run check` (lint, types, unit tests, content check) passes: 39 unit tests. `npm run build`
  and the Prettier check also pass.
- New tests:
  - `tests/unit/citations.test.ts`: marker parsing and quote matching.
  - `tests/unit/validate-content.test.ts`: the new rules, using the fixture
    `tests/fixtures/content-pins/`.
  - Two cases in `tests/unit/mcu-lab.test.tsx`: a written part card with sources, and a shared pin
    card.
- New e2e test `tests/e2e/datasheet-viewer.spec.ts`: it opens a schematic citation and checks the
  canvas and quote mark, page navigation and Escape; it also checks the link-only `#page=` link.
  Passes.
- The viewer's matching was checked in Node against the real hosted PDFs: all 117 hosted quotes
  resolve to text in the layer, so all are highlighted.

## What has to be done now

1. **Phase 2 verification: done (21 Nov 2026).**
   - `npm audit signatures`: all 307 packages have verified registry signatures (120 with
     attestations). `npm audit`: 0 vulnerabilities.
   - `npm run test:e2e`: 7 of 7 passed, including the two datasheet viewer tests.
   - `npm run check`: 41 unit tests pass; content OK with every quote verified.
   - The viewer and cards were checked in screenshots (light and dark). Citation numbers now sit
     tight against the text, grouped ones read "2, 3", and a number never wraps away from its
     unit (`keepUnits` in `app/lib/citations.ts`).
   - **Still open:** the ATmega328P link
     (`https://docs.arduino.cc/resources/datasheets/ATmega48A-PA-88A-PA-168A-PA-328-P-DS-DS40002061B.pdf`)
     could not be opened from the test environment. The owner clicks one ATmega328P source once;
     if it fails, update `url` in `content/datasheets/registry.json`.
2. **Owner review of the 66 cards:** flip `status: draft` to `checked` as each is confirmed. A few
   sentences explain general electronics (decoupling capacitors, ferrite beads, resettable fuses,
   varistors, the resonator) with only the schematic as a source, because manufacturer datasheets
   were deferred. Adding those datasheets later (after approval) would let these cite properly.
3. **Then phase 3 (Ask), only after the owner says go:**
   - Build an offline pipeline that chunks the datasheets into passages, using the existing
     per-page text and `DatasheetChunkSchema` in `app/schemas/datasheet.ts` (`id`, `doc`, `page`,
     `section`, `text`).
   - Embed the passages with Transformers.js and combine with keyword search.
   - Answer with WebLLM, citing pages and reusing the citation UI and PDF viewer.
   - Without WebGPU, fall back to showing passages only.
   - Answer only from the project's datasheets.
   - **List every model or package to download, with its official source, and wait for approval
     first.**
   - The checks in "Rules from the owner" apply to each new package.
   - Stop and summarise when phase 3 is done.

## Phase 4: what was done (21 Nov 2026)

No new packages or downloads. Everything is built from the ATmega328P datasheet already in the
project and Arduino's CAD file.

- **Chip model** `content/chips/atmega328p.json`: 17 blocks (CPU core, flash, SRAM, EEPROM, clock,
  power/sleep/reset, interrupts, ports B/C/D, timers 0/1/2, ADC, USART0, SPI, TWI; 18 with the
  analog comparator added in the second round), 71 registers (73 later)
  with every bit explained (reserved bits too), and the 28 pins of the Uno's DIP package. Each
  register cites its description page with the heading as the quote; each block's text cites
  per paragraph, like the cards. Board facts in it (Y2 resonator, RXD/TXD to the 16U2) cite the
  schematic. It was written with a one-off script that took register names, addresses and bit
  positions from the datasheet's own bit tables; the JSON is now the source.
- **Schema** (`app/schemas/chip.ts`): a bit field can span several bits (`width`) or be
  `reserved`; every bit of a register must be covered exactly once; registers get a `title`;
  blocks get a diagram `layout`; the chip gets a `pinout` citation; pins are keyed by package
  number (GND appears twice).
- **Checker**: block text follows the card rules; with the datasheet text cached, each 8-bit
  register's bit names are compared with the bit table on its cited page (50 registers compared,
  all match); a part card's `chip: atmega328p` makes the checker compare the chip's pins with the
  pin names in Arduino's CAD file.
- **App**: chip explorer at `#/mcu/chip/atmega328p` (`app/routes/ChipPage.tsx`,
  `app/components/chip/`, `app/lib/chips.ts`). Block list, SVG block diagram (pins on the die
  edge, gold selection), and a side card for a block, a register (bit strip of 4 bits per row,
  then every field with access and meaning) or a pin. State is in the URL (`?block=`,
  `?register=`, `?pin=<package number>`); Escape steps back one level.
- **Links**: chip pins trace to the board's headers through the CAD nets (PB5 → D13 and SCK on
  ICSP); the board's pin card links back ("inside the chip"). "Ask about this block" opens
  `#/ask?q=…`. The ATmega328P card has "Look inside the chip", and clicking the chip again in 3D
  opens the explorer (the hover label says so).
- **Tests**: unit 82 (new: `chip-model.test.ts` checks every register the five demos and the
  Arduino start-up code touch; `chip-page.test.tsx`; schema, checker and lab cases); e2e 13 passed
  (new `chip-explorer.spec.ts`, incl. a phone-width no-sideways-scroll check), Ask e2e skipped.

**Second round (after the owner's grilling session, same day).** Decisions: keep the two-click
open from 3D; two reading levels; settings tables; reset values; Arduino pin labels; analog
comparator block; review status per block; a pinout view; no Arduino-core text yet.

- **Reading levels** Basics (default) and In depth, a switch in the chip bar remembered per
  browser (`localStorage`). Every block has an In depth text with its own citations; every
  register an In depth description. Bit descriptions are shared. Only the chip explorer has
  levels for now.
- **Settings tables** for every multi-bit setting (clock selects, WGM, COM, MUX, REFS, ADPS,
  ADTS, UCSZ, UPM, UMSEL, SPR, TWPS, WDP, SM, CLKPS, EEPM, ISC, ACIS, …), each citing its
  datasheet table, shown under the field at both levels.
- **Reset values** per bit, read from the datasheet's "Initial Value" rows; the checker compares
  them, and access, with the datasheet for every 8-bit register. Registers show the reset byte in
  hex where it is fixed.
- **Analog comparator** block (ACSR, DIDR1, pins PD6 and PD7): 18 blocks, 73 registers now.
- **Arduino pin names** (D13, A0, RESET) under the chip pins, from the CAD nets.
- **Pinout view**: DIP-28 from the top (datasheet orientation), with port name, Arduino name and
  functions; Blocks / Pinout switch kept in the URL (`?view=pinout`).
- **Status**: every block `draft`, covering both levels and its registers.
- Tests: unit 90, e2e 15 passed (Ask e2e skipped).

**For the owner to look at:** both reading levels against the datasheet (flip a block's `status`
to `checked` when done); the pinout and diagram on the Mac in light and dark.

## Phase 11b: what was done (22 Nov 2026)

Agreed in the grilling session: an "On an FPGA" tab in the logic lab on an iCE40 HX1K (TQ144, as
on the iCEstick), nextpnr in a worker with automatic pins, nextpnr-viewer for the fabric with our
own summary and pin table as the accessible equivalent; the YoWASP package cut down to the HX1K
by a build-time plugin; a manifest and icons for installing; release 3 notes (the owner tags).

- **Packages** (checked: no install scripts, no dependencies, audit and signatures clean):
  `@yowasp/nextpnr-ice40` 0.12.0-dev.870 (ISC, YoWASP; its GitHub repository is archived while
  npm releases continue) and `nextpnr-viewer` 0.9.5 (MIT, EDAcation).
- **Plugin** (`tools/vite/fpga.ts`): replaces nextpnr's resource loader (which fetched 230 MB of
  every iCE40's database) with one that fetches an archive of only `ice40/chipdb-1k.bin`, made at
  build time from the pinned package (SHA-256 checked); rewrites the tools' fallback loaders so
  Vite doesn't ship the whole folder; points the viewer's seven other device drawings at nothing;
  and passes the viewer's renderer class by its real name (minification broke the lookup). Every
  replacement checks the exact code it replaces, so a new package version fails the build.
- **Flow** (`app/lib/fpga/`): the Yosys worker gains `synth_ice40`; nextpnr runs in
  `fpga.worker.ts` (`--hx1k --package tq144`, no constraints); `readPlacement` turns its report and
  placed design into resource use, maximum clock speed and port → package pin. The pin table
  (`hx1k-tq144.json`, 96 user I/O) comes from nextpnr itself: `npm run build:fpga-pins` constrains
  a one-pin design to each of the 144 pins in turn (and `--check`s in CI).
- **UI** (`app/components/logic/FpgaPanel.tsx`, loaded with the tab): Place on the FPGA, download
  progress, the fabric (colours from our tokens, its wire-list sidebar hidden), what it uses, clock
  speed, where the ports went; Yosys's or nextpnr's own words on failure. The strip grows taller
  for this tab.
- **Installable:** `public/manifest.webmanifest`, icons drawn from the favicon by
  `npm run build:icons` (Chromium, no new dependency), theme colours per scheme.
- **Budgets:** the first FPGA placement transfers about 12 MB (budget 13 MB). The tool budgets
  now count downloads made inside workers: the compiler's budget had been counting nothing (its
  real first compile is about 18 MB, within its 20 MB).
- **Release 3:** `docs/release-notes/v3.0.0.md`, CHANGELOG 3.0.0.
- **Tests:** unit 190 (new: the flow and the pin table); e2e 97 (new: the counter placed with its
  resources, clock speed and pins plus axe; a clockless module; the app's manifest and icons).

**Left for the owner (release 3):**

1. Try the FPGA tab on a few modules, and install the app from Chromium's address bar.
2. The viewer starts a little off-centre; it can be panned and zoomed. Say if you want it fitted.
3. Review the Pico texts (11a) and the release notes, check Safari, and tag `v3.0.0`.

## Phase 11a: what was done (22 Nov 2026)

Agreed in the grilling session: the original Raspberry Pi Pico (RP2040; rp2040js has no RP2350,
the Pi 5 can't run in a browser); Phase 11 split into 11a (the Pico) and 11b (FPGA view on an
iCE40 HX1K, installable app, release 3). Boot ROM without its RP2040-only float files (owner's
choice, with every resulting difference recorded in `docs/simulation-differences.md`, a file to
keep up to date from now on).

- **Sources and builds** (`tools/pico/`, README there): `setup:pico` fetches the Arm toolchain,
  CMake, pico-sdk, the boot ROM source and the STEP model, each hash-checked.
  `build:pico-sketches` builds the boot ROM (two documented changes: the float stub and one
  `.type` line) and five demos (`content/pico/sketches/`: Blink, Fade, Hello, Temperature, PIO
  blink), `-Og -gdwarf-4`, compiler floating point, our ELF readers instead of picotool.
  `build:pico-board` turns the STEP model into `public/models/raspberry-pi-pico.glb` and
  `content/boards/raspberry-pi-pico/board.json`. All three `--check` in CI.
- **Simulator** (`app/lib/pico/`): `Pico` drives rp2040js with a simulation clock, jumps over
  sleeps, steps PIO itself in simulated time (rp2040js ignores clock dividers), starts at boot
  stage 2, reports the float stub's breakpoint, names pins by chip (GPIO25). Its own worker; the
  engine, session, tracer and logic analyser now take the board as a parameter. The engine caps
  each slice at one frame of wall time, so a busy 125 MHz RP2040 runs slower than real time
  instead of blocking.
- **Labs** (`app/lib/lab.ts`): the Uno (`/mcu`) and the Pico (`/pico`, `/pico/chip/rp2040`)
  share every component through a lab kit: board, chip, demos, pin labels, what it supports (the
  Pico has no editor and no Events tab). One simulator session per board. A board switch in the
  lab, both boards on the home page. Tours name their board and can load another demo mid-tour.
- **3D board:** parts with package `STEP` are drawn from the model; the board itself too (green
  solder mask); `PICO-PINS` are castellated pads with per-pin hit boxes. Boards name their live
  LEDs in `parts.json` (`leds`).
- **Content** (all `status: draft`, quotes verified): 4 Raspberry Pi documents in the registry
  (datasheets link-only for size, schematic hosted); 13 part cards and 36 pin cards; `rp2040.json`
  with 17 blocks, 18 registers (32-bit, checked against the datasheet's bit tables by a new
  `checkWideBitTable`), 57 pins; demo metadata; the "Blink to PIO" tour (8 steps, three demos).
  The chip diagram spreads crowded pin groups along the edge, and each chip names its bus.
- **Tests:** unit 187 (new: seven Pico simulator tests on the real demos and ROM; tours run on
  their own board); e2e 96 (new: Pico Blink, Hello with echo, part and pin cards, chip explorer
  with axe, the whole tour, the board switch, a 700 KB budget for `/pico`). Local Playwright runs
  use 4 workers: more starved the machine (the compiler, Yosys and two simulators at once).

**Left for the owner (11a):**

1. Review the Pico cards, chip texts and tour (all `status: draft`).
2. Look at the Pico board in the browser: colours of the model's parts are ours (the STEP model
   has none).
3. Note: rp2040js bundles a Node-only `eval('require')` fallback for its clock helper; it never
   runs in a browser (it needs `performance` to be missing), but the build prints a warning.

## Phase 10: what was done (22 Nov 2026)

Agreed in the grilling session: build avr-gcc ourselves from the official sources Arduino's
toolchain-avr uses, compiled to WebAssembly with a pinned Emscripten; commit the files with hashes
and a `--check`; cc1plus, as and ld in a Web Worker with our own ELF-to-hex; the core and bundled
libraries precompiled natively; demos byte-identical; Blink under 10 s once loaded; Edit /
Compile and run / Back to the demo / My sketch in the Code tab; GCC's own messages with the lines
marked; line stepping through our own DWARF reader; our own service worker; the compiler loads on
first compile, measured separately from the page budgets.

- **Toolchain** (`tools/compiler/build.sh`, README there): GCC 7.3.0 + Arduino's Atmel patch, and
  Atmel binutils 2.26, configured as `gcc.build.bash` / `binutils.build.bash` do, built with
  emsdk 6.0.13 to `public/compiler/{cc1plus,as,ld}.{js,wasm}` (cc1plus.wasm 14 MB, 4.3 MB
  gzipped). **No source patches of our own**: configure answers, flags, and
  `-sEMULATE_FUNCTION_POINTER_CASTS` for as/ld (BFD's casted function tables). GCC's configure
  probes the pinned native `avr-as` (without it the debug line directives disappear). A clean
  build takes about 6 minutes in `/tmp/hardware-explorer-compiler`. MPC is 1.0.3 from GNU instead
  of Arduino's 0.9 from a third-party mirror (GNU doesn't host 0.9).
- **Sysroot** (`tools/build-compiler-sysroot.ts`): arduino-cli compiles the core and SPI, Wire,
  EEPROM, SoftwareSerial with the demos' flags; with avr-libc (Uno headers only), libgcc, the
  linker scripts and the core headers they are packed into `sysroot.bin` (2.3 MB, debug info
  stripped, deterministic archives). `manifest.json` has every file's SHA-256, the library objects
  in arduino-cli's link order, and the tools' hashes.
- **In the browser** (`app/lib/compile/`): `sketch.ts` turns the `.ino` into C++ like the Arduino
  tools (`#include <Arduino.h>`, prototypes, `#line`); `toolchain.ts` runs each tool once in a
  fresh instance with the driver's arguments (from `avr-g++ -###`) under its installed path (ld
  finds its scripts relative to itself); `elf.ts` writes Intel HEX as `avr-objcopy -O ihex -R
.eeprom` does and reads the DWARF 2–4 line table as `avr-objdump --dwarf=decodedline` lists it.
  The worker checks every download against the manifest and imports the tools' JavaScript from
  the checked bytes.
- **Code tab:** Edit (on a demo: a copy of it; if that would replace a different My sketch, it
  asks), the editor (the logic lab's CodeMirror editor, now `app/components/CodeEditor.tsx`, with
  C++ highlighting; loads only when editing), Compile and run (Ctrl/Cmd+Enter), Back to the demo,
  download progress, GCC's raw messages with the lines marked and "line N" buttons. A compiled
  sketch is a new simulator source (`kind: 'sketch'`) that keeps the parts and pins of the demo it
  started from, steps line by line like a demo, and offers Download .hex. The run bar lists My
  sketch once one is kept (`localStorage`, `hardware-explorer:my-sketch`).
- **Offline:** `public/sw.js` (registered only in the built site): pages network-first, hashed
  assets and the compiler's files (fetched with `?v=<sha>`) cache-first.
- **Licences page:** a new section for the compiler (GCC, Binutils, GMP, MPFR, MPC, avr-libc,
  Arduino core, Emscripten) with the texts from their sources and a link to `tools/compiler` as
  the source recipe.
- **CI:** `build:compiler-sysroot -- --check` in the main job; a separate Compiler workflow
  rebuilds the WebAssembly tools and compares when they change (or by hand).
- **Dev container:** the image now has build-essential, flex, bison, m4, texinfo, xz-utils, bzip2,
  patch and file (only for rebuilding the compiler).
- **Tests:** unit 179 (new: all six demos compiled with the WebAssembly tools in Node match their
  hex and line tables; GCC and linker errors land on the right lines; prototype generation);
  e2e 87 (new: Blink compiles in the browser to the committed bytes, a second compile well under
  10 s; every demo byte-identical in Chromium; an error with the line marked, axe, My sketch kept
  over a reload, Back to the demo; offline after one visit; the compiler's own budget of 20 MB,
  the page budgets unchanged).

**Left for the owner:**

1. Try it: Code tab → Edit → change Blink's delay → Compile and run; make a mistake; reload.
2. Run the Compiler workflow once on GitHub: it rebuilds on x86-64 (this build ran on arm64), which
   is the real test that the committed WebAssembly files are reproducible anywhere.
3. The repository link on the licences page points at
   `github.com/KaanSerdaroglu/Hardware/tree/main/tools/compiler`; it must be public for the GPL's
   source offer to hold.

## Phase 9: what was done (22 Nov 2026)

Agreed in the grilling session: three lessons (counter, PWM, shift register) compared with the
real blocks in avr8js; Compare records a window and clocks the learner's module through the same
ticks; a new SPI send demo; the SPI waveform drawn from the byte and settings (avr8js does not
drive SCK/MOSI), labelled as drawn; steps, hints and a solution; done when the window(s) match;
links both ways; release 2 = the `v2.0.0` tag the owner creates.

- **Chip side** (`app/lib/logic/lessons/chip.ts`): Timer0 sampled once per timer tick from
  avr8js's own counter (`debugTCNT`) and the overflow flags it raises (`Uno.flagTotals`, a new
  running total); PWM windows start at a wrap with OC0A connected and OCR0A steady (Fade's 0 and
  255 are plain writes, skipped); SPI bytes come from a hook on `onByte` (`Uno.spiSent`: value,
  cycle, SPCR/SPSR), drawn per Figure 19-3 for mode 0, MSB first, with the clock rate from SPCR.
- **Learner side** (`compare.ts`): fixed ports per lesson (`LESSON_PORTS`), reset for the first
  tick, then one clock tick per chip tick; windows of 512, 768 and 16 (+1) ticks. The browser runs
  this on a headless copy of the circuit (`runner.ts`, loaded on Compare: about 17 KB), with one
  simulated chip per lesson on the page's main thread (not the board's simulator worker), which
  keeps running between compares (Fade moves 40 ms on).
- **Content:** `content/logic/lessons/<id>/` with `lesson.json`, `skeleton.v`, `solution.v`
  (`LogicLessonSchema`; the checker verifies the block name, demo, files and every citation).
  Texts were generated with a scratchpad script that located every quote; all `status: draft`.
  `content/sketches/spi-send/` is the new demo (1266 bytes). Chip cards say "Lesson: …" where a
  lesson rebuilds the block (instead of the starter link).
- **Tests:** unit 164 (new: each solution matches the real block over two windows, with two
  different duty values or bytes; each skeleton builds and does not match); e2e 82 (new: each
  lesson end to end, wrong ports named, keyboard, tours page, axe on a lesson with a comparison,
  budget for `/logic?lesson=pwm`: 566 KB).

**Left for the owner (release 2):**

1. Review the lesson texts, hints, starter texts and messages (all `status: draft`).
2. Try a lesson in Safari, and a short VoiceOver pass of the logic lab.
3. Tag `v2.0.0` (release text: `docs/release-notes/v2.0.0.md`).

## Phase 8: what was done (22 Nov 2026)

Agreed in the grilling session: DigitalJS for the interactive circuit (no netlistsvg); waveforms in
the app's own analyser style (no Surfer); CodeMirror 6 (not Monaco); synthesisable modules only,
driven by switches, number boxes and a clock (no test benches); Yosys manual and datasheet as
sources; about ten plain-English messages; a third-party licences page.

- **Packages** (owner-approved, `--ignore-scripts --save-exact`, audit 0, signatures verified):
  `@yowasp/yosys` 0.70.1258, `digitaljs` 0.14.2, `yosys2digitaljs` 0.10.3, `@codemirror/{state,
view,language,commands,legacy-modes}`, plus `@lezer/highlight` 1.2.5 listed directly (already
  in that tree). 73 new packages in all; none has an install script.
- **Pipeline:** `app/lib/logic/synth.ts` runs Yosys (`read_verilog -sv; hierarchy -check
-auto-top; proc; opt_clean; check; opt; fsm; memory -nomap; wreduce -memx; opt -full`) and
  converts with `yosys2digitaljs/core`; the same code runs in the worker (`yosys.worker.ts`) and
  in Node tests. `circuit.ts` (`LogicRun`) drives DigitalJS: inputs, a clock (one tick = rising +
  falling edge), and 128 samples (64 ticks) of history; every change is settled at once instead of
  DigitalJS's 10 ms timer, so shown and recorded values are always final.
- **Messages:** `diagnose.ts` reads Yosys's log (syntax errors, implicit wires, unknown modules,
  conflicting drivers, logic loops, latches) and adds checks Yosys does not make (test-bench code,
  `=` in clocked blocks, which module of several is shown). Texts in `content/logic/messages.json`,
  each cited; the checker requires one per id in `MESSAGE_IDS`. Not covered: width mismatches
  (Yosys gives no warning and the manual has no passage to cite) and reg/wire misuse (shown in
  Yosys's own words only, for the same reason).
- **Yosys manual** (`tools/sources/yosys-docs/v0.70/`, 106 `.rst` files, ISC, each checked against
  GitHub's blob hash): a code source like the Arduino core, so quotes are verified.
- **Page** `#/logic?module=<id>`: modules and explanation, editor (Ctrl/Cmd+Enter builds; Tab
  leaves the editor), circuit with clock (Step, Run, 1–10 Hz), strip with Inputs and outputs,
  Waveforms (also as a table) and Messages. Edits are saved per module in localStorage
  (`hardware-explorer:logic:<id>`); "Reset to original". Timer/Counter0's card links to the
  counter starter and back.
- **Loading:** the page and the circuit view transfer 556 KB (budget 650 KB). Yosys loads in its
  worker in the background: about 16 MB compressed (`yosys.core.wasm` 69 MB raw), kept by the
  browser cache. DigitalJS is used with its dagre layout; elkjs (455 KB compressed) and jQuery
  UI's dialog and theme are swapped for stubs (`app/lib/logic/stubs/`, Vite aliases), and its
  windows open in a native dialog. DigitalJS's stylesheet sets the page's body font, which
  `circuit.css` resets.
- **Licences:** a Vite plugin (`tools/vite/licences.ts`) records every npm package whose code is
  in the build (page and workers) with its licence files into `third-party-licences.json`;
  `#/licences` shows them with the content sources. 102 packages; four ship no licence file
  (shown with their declared licence and repository).
- **Tests:** unit 156 (new: every starter's behaviour with the real Yosys and DigitalJS,
  diagnosis of 13 mistakes, checker rules); e2e 74 (new: each starter Build → circuit under 5 s,
  switches and in-diagram clicks, counter clock and waveforms, error message and marked line,
  saved edits, chip links, licences; axe on the logic and licences pages; budget).

**Left for the owner:** review the starter texts and messages (`status: draft`); try the lab in
Safari (Yosys's WebAssembly is the part most likely to differ).

## Phase 7: what was done (21 Nov 2026)

Agreed in the grilling session: Ask moves to after phase 11 (its links hidden behind
`ASK_ENABLED` in `app/lib/features.ts`); tours drive the existing pages through the URL
(`?tour=blink&step=3`); tours step through the demo code line by line; Arduino core source becomes
citable; automated tests stay Chromium-only with a manual Safari check; the deploy workflow is
manual-only (private repository); release 1 = the `v1.0.0` tag the owner creates.

- **Line-by-line code**: demos are built with `-Og -fno-lto` (and `--clean`, so a cached core
  can't change the result); `build:sketches` reads each `.elf`'s line table with the toolchain's
  `avr-objdump` into `content/sketches/manifest.json`. The simulator follows the lines (`Step line`,
  breakpoints, run to line); the Code tab highlights the current line and shows "what this line did"
  (register fields, pins, interrupt routines, time) since the last stop.
- **Code citations**: `content/code-sources.json` (Arduino AVR core 1.8.8, files identical to the
  GitHub tag); citations `{source, file, lines, quote}` link to GitHub and are checked against the
  installed core.
- **Tours**: `content/lessons/*.json` (Blink, Fade, Read a sensor, Hello Serial), written with a
  scratchpad generator that looked up every page and line; `TourProvider` applies step actions
  (navigate, load, run to line / until event / for a time, open a tab) and waits for press / turn /
  send. Tour panel, tours page with the "Tour suggestions" switch, a first-visit welcome card,
  "Take the tour" on related cards, Tours in the header.
- **Accessibility**: a scan of every page found no unnamed controls, unlabelled inputs, duplicate
  ids or missing headings; tours move focus to each step's title and announce their status;
  keyboard tests. Fixed: the skip link changed the hash route (it now moves focus).
- **Loading budget**: a browser test. Two cuts got the pages under it: the simulator (avr8js) was
  also in the main bundle through one constant (now `app/lib/sim/constants.ts`), and the YAML
  parser shipped for the cards (now split at build time by a small Vite plugin, `?card`). Now
  home 210 KB, chip explorer 271 KB, board 601 KB.
- **Tests**: unit 134 (new: line stepping, every tour's run actions on the real demos); e2e 37
  (new: the four tours end to end, tours page, keyboard, budget).

- **axe** (owner-approved): `@axe-core/playwright` 4.13.0 and `axe-core` 4.13.0 (dev only;
  Deque's maintainers, signed SLSA provenance, no install scripts, `npm audit` 0, signatures
  verified; the 10 KB wrapper read in full). `tests/e2e/a11y.spec.ts` checks 11 views in light and
  dark against WCAG 2.1 A/AA: no violations. A planted unnamed button and image were caught, so
  the check is live. Browser tests now 59.

**Left for the owner (release 1):**

1. Run one tour in Safari (and Firefox) and a short VoiceOver pass on the Mac.
2. Review the tour texts (`status: draft`), then tag `v1.0.0`.

## Phase 6: what was done (21 Nov 2026)

Agreed in the grilling session: three block states (off, on, active with a short pulse; steady
with reduce motion); live register values with changed bits flashing; an Events tab (rates, folded
recent changes, "pause on"); a logic analyser tab (exact edges, 1 ms to 5 s windows, 5 s history,
cursor, frequency and duty, up to 8 pins, 4 on phones). No new dependencies.

- **Worker side** (`app/lib/sim/uno.ts`, `vectors.ts`): wraps the CPU's `setInterruptFlag` (every
  peripheral raises its flags through it) to count events by vector name from the datasheet's
  Table 12-6; spots interrupt entry from the program counter landing on a vector; reads all 73
  modelled registers each frame (direct memory reads, no side effects); records every pin edge
  with its cycle, up to 2,000 per pin per frame, then a duty-cycle band. "Pause on" stops right
  after the instruction that raised the flag.
- **Page side** (`app/lib/sim/trace.ts`): block states from register rules (PRR switches blocks
  off) and the frame's events; changed bits; event rates over the last second; folded recent
  changes; 5 s waveform history and `waveStats` (frequency, duty).
- **UI**: diagram states and pulse, interrupts block shows the last vector, dots in the block
  list, live hex in block cards, "Now" and live bits in the register view, Events and Logic
  analyser tabs, "Add to logic analyser" on board and chip pin cards. A demo's potentiometer
  voltage now lives in the session (2.5 V at load), so AnalogRead works from the chip page too.
- **Worth knowing**: Arduino's start-up code switches on the ADC and Timers 1 and 2 for every
  sketch, so they show as "on" even in Blink; that is the real chip state.
- **Tests**: unit 124 (new `sim-trace.test.ts`: GPIO, timers, ADC, USART, pause on, and the
  blocks each demo lights; Events and analyser UI); e2e 25 (new `tracer.spec.ts`). Speed with the
  tracer: about 2.6× real time in the container.

## Phase 5: what was done (21 Nov 2026)

Agreed in the grilling session: run bar inside the lab (`#/mcu?sketch=blink`, same chip on the
chip page); on-board LEDs and header pin levels in 3D; a 2D parts tray (3D wires and parts are a
later idea); pin levels only on the chip views (blocks and registers are phase 6); our own five
sketches; compiled once and committed, CI checks they rebuild identically; your own `.hex`; serial
monitor and Code tab under the board.

- **New dependencies** (owner-approved, all checked): `avr8js` 0.21.1 and `@wokwi/elements` 1.9.2
  (both rebuilt from their GitHub tags and compared with npm: avr8js byte-identical, elements
  identical apart from whitespace inside CSS/SVG strings), `lit` 3.3.3 and its parts (signed SLSA
  provenance). No install scripts; `npm audit` 0; `npm audit signatures` all verified.
- **Toolchain** (dev container and CI only, never in the site): `tools/sketches/setup-arduino.sh`
  installs arduino-cli 1.5.1 (SHA-256 pinned for Linux x64 and ARM64; Arduino publishes no
  signature) and `arduino:avr@1.8.8` with avr-gcc 7.3.0-atmel3.6.1-arduino7 from
  `downloads.arduino.cc` (signed package index) into the gitignored `tools/.cache/arduino/`. The
  container needs `./scripts/devcontainer.sh firewall "downloads.arduino.cc"` for that host.
- **Sketches** in `content/sketches/<id>/` (Blink D13, Fade D6/OC0A, AnalogRead A0, Serial hello
  and echo, Button D2 with pull-up). `npm run build:sketches` writes `public/sketches/*.hex` and
  `content/sketches/manifest.json`; `-- --check` (in CI) rebuilds and compares.
- **Simulator** (`app/lib/sim/`): `Uno` (avr8js CPU, timers, ports, USART, ADC, SPI, TWI,
  EEPROM, watchdog, with per-pin duty and PWM tracking), `Engine` (real time, 0.1×, 0.01×, max;
  step one instruction or 1 ms), a Web Worker, and `SimSession` on the page, provided app-wide so
  board and chip pages share one chip; it pauses outside the lab.
- **UI**: run bar (sketch picker, your own `.hex`), 3D LED glow and header pin marks (gold high,
  grey low, ring for PWM) read per frame without React re-renders, parts tray (Wokwi LED,
  pushbutton, potentiometer), `1`/`0`/`PWM` labels on the chip diagram and pinout, serial monitor
  with send box, Code tab with the source and its sources. The board's reset button resets the chip.
- **Tests**: unit 107 (new: HEX parser, Uno core with hand-assembled programs, engine timing,
  session and run bar with a fake worker, and the five demos' pin and serial behaviour on the real
  `.hex` files); e2e 21 (new `simulation.spec.ts`), Ask e2e skipped.

**For the owner to look at:** each demo on the Mac (light and dark, phone width); whether the
pin marks and LED glow read well; the sketch comments.

## Phase 3 (Ask): paused on 21 Nov 2026

**Owner decision:** Ask is set aside for later; work continues with phase 4. It stays a core
feature and comes back before release 1 (phase 7), unless the owner decides otherwise.

- **Why:** the models are installed and were evaluated (`tools/.cache/ask/evaluation.md`). The best
  pair, bge-small-en-v1.5 + ms-marco-MiniLM-L6-v2, finds the right page in the top 5 for only
  **29 of 40** questions (bar: 36). The Ettin rerankers made results worse (17–24/40). Many misses
  land on electrical-characteristics or register-summary pages instead of the overview or
  pin-description page (q03–q05, q16, q17, q22).
- **State left in place:** the code (`tools/ask/`, `app/lib/ask/`, `app/routes/AskPage.tsx`) stays.
  No search index has been built (`public/ask/` doesn't exist), so the Ask page shows its
  "index missing" note, and the parity and Ask e2e tests skip. `npm run check` and `npm run build`
  pass without it. The downloaded models in `public/models/` remain gitignored.
- **Ideas for when it resumes:** chunking by datasheet section instead of by page, boosting
  overview/pin-description pages, adding section titles to each passage, a larger keyword weight,
  or a stronger embedding model. Re-run `npm run ask:evaluate` after each change.

The notes below describe the state at the time of pausing.

### State on 21 Nov 2026

Code is written; it is waiting for the owner to download the candidate models. Full guide, model
list and commands: `docs/ask.md`.

- **Decisions (owner):**
  - Python for the offline half (`tools/ask/`: chunking, embedding, index, evaluation).
  - TypeScript in the browser (`app/lib/ask/`, `app/routes/AskPage.tsx`).
  - Embeddings run with onnxruntime + Hugging Face tokenizers in both halves. Transformers.js was not
    used, because of its onnxruntime-node install script and its unused sharp dependency.
  - The search model is hosted with the app in `public/models/`.
  - Candidates are measured on the 40 test questions before choosing: 3 embedding models and 3
    rerankers. On 21 Nov 2026 the owner swapped two older candidates for newer ones: gte-small →
    mdbr-leaf-ir, and mxbai-rerank-xsmall-v1 → the Ettin 17M and 32M rerankers (why: `docs/ask.md`).
  - Retrieve the top 20 (meaning + keywords, merged by reciprocal rank fusion), rerank, keep 5.
  - Answer model: Qwen2.5 1.5B via WebLLM. It is swappable for Claude (the learner's own key,
    Anthropic's SDK) or any OpenAI-compatible API; "passages only" is the fallback.
- **New packages:**
  - npm (checked, audited, signatures verified): `onnxruntime-web` 1.31.1,
    `@huggingface/tokenizers` 0.2.0, `@mlc-ai/web-llm` 0.2.89, `@anthropic-ai/sdk` 1.12.0.
    protobufjs (via onnxruntime-web) has a postinstall that only prints a version warning; installs
    use `--ignore-scripts`.
  - Python, at image build, pinned, wheels only: onnxruntime, tokenizers, numpy.
- **Not yet run:** none of the Python code has been executed (there was no Python until the
  container rebuild). The browser parity test and the Ask e2e test skip until `npm run ask:build` and
  `npm run ask:parity` have run.
- **Next steps:**
  1. Rebuild the container.
  2. The owner downloads the models into `public/models/`.
  3. `npm run ask:evaluate` → `ask:build` → `ask:parity` → `npm run check` → `test:e2e`.
  4. Un-ignore the chosen models in `.gitignore` and delete the others.
  5. Try real answers in Chrome on the Mac.
- **Done when (brief):**
  - The right page is in the top 5 for at least 36 of 40 questions.
  - Every generated answer carries a valid citation (enforced by `checkAnswer`).
  - The fallback works.

## Commands

```sh
npm run dev                 # dev server, http://localhost:5173
npm run check               # lint + types + unit tests + content check
npm run build               # production build
npm run test:e2e            # Playwright browser tests
npm run build:board         # regenerate content/boards/arduino-uno/board.json from the CAD files
npm run extract:datasheets  # datasheet page text → tools/.cache (lets check:content verify quotes)
```

## Layout

- `app/`: React app. `schemas/` holds the zod schemas; `lib/` has board model, cards, citations
  and datasheets; `components/mcu/` has the lab panels; `components/datasheet/` has the viewer;
  `routes/` has the pages.
- `content/`: teaching content. `boards/arduino-uno/` (`board.json` generated, `parts.json`
  hand-written), `datasheets/registry.json`, `parts/`, `pins/`, `chips/` (empty, phase 4),
  `lessons/` (empty, phase 7). `content/README.md` documents the format rules.
- `tools/`: `build-board.ts`, `extract-datasheets.ts`, `check-content.ts`, `lib/` (validator,
  datasheet text helpers) and `sources/` (CAD files and local datasheets, each with `SOURCE.md`).
- `public/datasheets/`: hosted Arduino PDFs.
- `tests/`: `unit/`, `e2e/` and `fixtures/`.

## Design system (keep consistent)

- Colours:
  - Paper `#e9ece6`, panel `#f6f7f4`, ink `#17201d`, muted `#56605b`.
  - Line `#cdd3cc`, mat `#d7dcd6`, grid `#c3cac2`.
  - ENIG gold `#c08a12` (text-safe `#7a5600`), gold wash `#f3e6c4`.
  - A dark set exists in `app/styles.css`. The board keeps its real soldermask teal.
- Type: Atkinson Hyperlegible Next for UI and reading. Atkinson Hyperlegible Mono only for real
  identifiers (refdes, part numbers, pin and register names).
- One bold move: gold selection (outline, footprint, pins, the wired-to chip leg, and quote marks
  in the PDF viewer). Everything else stays quiet.
- Sentence case, no all-caps labels, no middle-dot meta strings.
