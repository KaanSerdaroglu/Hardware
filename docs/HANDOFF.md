# Handoff: where the project stands

> The project as it is now, part by part, is described in `docs/PROJECT.md`; keep that file
> current with every change. This file is the history of the phases and their decisions.

Written at the end of the claude.ai session that built phases 0 and 1
(https://claude.ai/code/session_01UwUXjPHHy8SrWdLonXCn87, 21 Nov 2026), so a Claude Code session
in the dev container can continue without that conversation.

For the current continuation brief, read [SESSION-TRANSFER.md](SESSION-TRANSFER.md). It distinguishes
the original release phases from the circuit extension and records the latest owner preferences.

## The plan

### Circuit workspace extension: phase 7 (23 Nov 2026)

The owner tested and committed Phase 6 and authorized Phase 7, answering a short interview (Phase 7
Q1–Q8, recorded in [the Phase 7 delivery](circuit-phase7.md#decisions)). Six guided circuit
lessons now load example circuits, cite datasheet pages or model profiles, and unlock each step
when live checks (current, voltage, findings, NPN state, transcript, ADC, glow, parameters,
presses) are met. Lesson goals appear only in the lesson panel. Two broken examples were added
(LED reversed; floating button input with a generated AVR fixture). The page gained a Lesson
chooser, a "How this simulator works" section and a polite diagnostics announcement; the Tours page
lists the lessons with per-browser finished marks.

Budgets: `/circuits` transfers 318 KB (limit 350), the worker reaches 0.55–0.74× real time at a 4×
target on the container (floor 0.15×), and a long busy run stays within every cap. The circuit is
not real-time on that machine because the worker computes for at most 10 ms per ~33 ms frame; that
is reported to the owner rather than changed. Accessibility: axe on `/circuits` and two lessons in
light/dark, a keyboard-only lesson completion and a fresh-browser export round trip pass.

No dependency, download, mesh or project-format change. Lesson quotes reuse passages already cited
elsewhere, because no datasheet text cache exists in the container. All lessons are `draft`.

**Next action belongs to the owner:** test Phase 7, review the lesson content and commit when
satisfied. This completes the approved circuit-workspace plan; later scope (Pico circuits, several
boards, SPI/I²C, more components) needs a new request.

### Circuit workspace extension: phase 6 (23 Nov 2026)

The owner authorized Phase 6 and answered a short design interview (Phase 6 Q1–Q11, recorded in
[the Phase 6 delivery](circuit-phase6.md#decisions)). The UART terminal now communicates through the
project's wires: terminal and USART0 transmitters schedule frame levels at simulated cycles, the
network solves them, and both receivers sample solved net levels with three-sample majority.
`McuUart` exclusively owns USART0 in the circuit runner (two-character FIFO, firmware-visible FE0/
DOR0/UPE0, pin ownership); the explorer's direct serial path is never used there. Wiring, ground,
contention, mismatch, framing, overrun and unrouted-traffic problems have persistent diagnostics.
Four examples use the bundled `serial-hello` firmware. At the owner's request (Q11) the idle
USB-serial chip is modeled on D0 through RN4 1 kΩ, so a floating D0 now reads high.

No dependency, download, mesh or project-format change was added. Two Phase 4 tests that asserted
UART was unsupported were updated. Validation: 323 unit tests passed (one existing skip); 19 circuit
desktop browser tests (including 4 new UART tests) and 6 explorer simulation tests passed; lint,
TypeScript, content validation, `check:circuit` (32 cases / 73 checks) and the build pass. Phone
tests were excluded as previously requested.

Phase 6 was tested and committed by the owner before Phase 7 began.

### Circuit workspace extension: phase 5 (23 Nov 2026)

The owner authorized Phase 5 and explicitly discontinued phone-display checks. The existing NPN
component now participates in synchronous Uno circuit simulation, with separate base/collector/
emitter currents, Off/Saturated switch/Limited base drive/Unknown states, VBE/VCE and dissipation.
Detected terminal mistakes, unsupported emitter topology, weak drive and overloads produce persistent
explanations and correction hints. Two runnable examples use the existing button firmware.
See [Phase 5 model limits and visual walkthrough](circuit-phase5.md).

The grounded-emitter electrical profile is authored, not a manufacturer SPICE model. Its conservative
10:1 drive budget uses the 2N3904 saturation-test ratios; the nominal coefficients stay within the
cited voltage bounds at 10 mA/1 mA and 50 mA/5 mA collector/base current. Those source tests are pulsed;
this is not a full characteristic fit or amplifier validation. The onsemi rev. 3 PDF was read after
an advance web-request announcement. No dependency, downloaded file, mesh or schema migration was
added. Floating operating points remain Unknown and stop with hints; examples use explicit base
pull-down and collector resistors rather than hidden solver leakage.

Desktop validation covers both examples, actual firmware, correction/history, overload/undo,
disconnected-emitter reporting and paused reload, plus existing circuit assembly/project regressions.
Desktop captures were inspected. Phone tests were excluded as requested.

Validation: 304 unit tests passed (one existing skip), 14 desktop browser tests passed. Production
build, TypeScript, ESLint, content validation, changed-file formatting and the shared feasibility
harness (32 cases / 73 checks) pass.

Phase 5 was tested and committed by the owner before Phase 6 began. Earlier delivery notes below
are historical.

### Circuit workspace extension: phase 4 (23 Nov 2026)

The owner authorized Phase 4. The circuit editor now has a separate worker running bounded
quasi-static resistor, pot, switch, LED and diode models coupled synchronously to Uno GPIO/PWM
and ADC. It includes Run/Pause/Step/Reset, live saved pot settings, transient button controls,
voltage/signed-current tables, LED glow, a bounded digital trace and persistent fault history with
hints, source-page links and affected-object selection. Five examples provide visual entry points.
See [Phase 4 model limits and visual walkthrough](circuit-phase4.md).

The Phase 1 kernel is shared with production. Device equations and nominal ratings are explicit
teaching profiles, not manufacturer SPICE models. Unused breadboard contacts are excluded from
solver capacity. Unknown inputs stay unknown; immediate masks and interrupt save/restore retain
validity without changing interrupt timing. Program loading verifies hashes and rejects stale
responses. Electrical edits pause while preserving CPU state; layout edits keep running; program
changes/restores/Reset start fresh. This phase adds no dependencies or downloaded assets.

Validation: 286 unit tests passed (one pre-existing skip), 19 targeted browser checks passed,
including assembly, underside views, accessibility and the feasibility report. Build, TypeScript,
ESLint and content validation pass. An unrelated Pico timing test exceeded its timeout under
concurrent browser load; its isolated rerun and the full sequential unit run both passed.

**Next action belongs to the owner:** test Phase 4 and commit when satisfied. **Stop here; do not
begin Phase 5 until explicitly requested.** Earlier delivery notes below are historical.

### Circuit workspace extension: phase 3 (23 Nov 2026)

The owner authorized phase 3 after testing/committing phase 2. `#/circuits` now includes the
3D assembly: Explore/Arrange/Wire modes, movable/rotatable Uno and components, whole-part
breadboard snap previews, selectable named terminals, terminal-based wires, bend/color controls,
fit/focus/top/underside cameras and equivalent keyboard-accessible forms. Preview/apply/cancel
keeps pointer motion out of autosave and history; applying one placement is one undoable edit.
Moving a breadboard carries inserted components and wire endpoints without changing topology.

The Uno reuses existing geometry. Other parts are generated illustrations with reference-page
citations and explicit software-defined formed-lead footprints. No manufacturer mesh is claimed.
The existing virtual breadboard v1 contact layout and serialized schema are unchanged; its new
geometry is 50 × 84 × 8 mm. Old logical insertions are preserved and visibly flagged when their
geometry does not fit. Graphics failures leave the named connection/placement forms usable.
Electrical behavior, real component calibration and wired UART execution remain later phases.
See [phase 3 model provenance, limits and visual walkthrough](circuit-phase3.md).

Validation: 265 unit tests passed (one pre-existing skip), 16 targeted browser checks passed,
including mobile accessibility, graphics fallback and existing board underside views. TypeScript,
production build, ESLint, content validation and changed-code formatting checks pass. Desktop,
underside and phone screenshots were inspected locally.

Official documentation was researched online with advance announcements. No packages, source
PDFs or model archives were added/downloaded into the repository; no commits or pushes were made.

**Next action belongs to the owner:** test phase 3 and commit when satisfied. **Stop here; do not
begin phase 4 until explicitly requested.** The phase 2 notes below are historical.

### Circuit workspace extension: phase 2 (23 Nov 2026)

The owner approved all sixteen scope decisions in [the circuit workspace plan](circuit-workspace-plan.md)
and authorized implementation one delivery phase at a time. **After each phase, stop, explain
what changed and how to test it visually, then wait for the owner. The owner makes all commits.**

Phase 1 adds the isolated `tools/circuit/` numerical/UART proof and `npm run check:circuit`.
It generates `public/generated/circuit-feasibility.html` for visual inspection: working circuits,
fault explanations/hints, measurements and sampled UART plots. The existing app is unchanged.
See [phase 1 results, limitations and test steps](circuit-phase1.md) and
[source audit](circuit-phase1-sources.md). The custom PWL approach is selected for the bounded
initial scope; fixture parameters are synthetic, physical component calibration is still required,
and ngspice has not been installed or benchmarked. No packages/assets were downloaded.

The owner then authorized **phase 2: project and connections**. The app now has a lazy-loaded
`#/circuits` page, reached through **Circuit projects** in the main navigation. It provides a
form-based connection editor, component settings and saved placement, explicit lead insertions,
contact-map highlighting and connection-group inspection. This page deliberately has no Run
control or 3D scene: geometry belongs to phase 3, electrical behavior to phases 4–5, wired UART
execution to phase 6. The virtual UART can be added and wired as a saved connection plan now.

The version 1 schema, fixed-contact net compiler and transactional session live in
`app/schemas/circuit.ts` and `app/lib/circuit/`. Edits are validated before publication, retain
stable terminal identities, distinguish layout/electrical revisions and support 50-step undo/redo.
Breadboard movement carries inserted parts using relative transforms. Deleting a breadboard
detaches its parts at their world positions. Wire crossings never create implicit junctions.

Browser autosave uses `hardware-explorer:circuit:v1`; strict JSON export/import includes programs
(manifest ID + checksum for bundled images, embedded text for uploaded HEX). Invalid imports
preserve the project. Storage errors remain visible; unreadable saved data and conflicting
other-tab writes block autosave until explicit replacement. Recovery export preserves the saved
copy. Imported/reopened projects are stopped; history and resolved diagnostics are session-local.

The breadboard is an explicitly **virtual v1 definition** (30 split rows, four separate continuous
25-hole rails), not the candidate BB400 or a downloaded manufacturer model. Lead insertion is a
logical binding only in this phase; physical fit is not checked. Preserve this version's semantics
if later geometry adopts a different manufacturer layout. No new dependencies, web requests,
downloads or commits were made.

**Next action belongs to the owner:** visually test [the phase 2 walkthrough](circuit-phase2.md)
and commit when satisfied. **Stop here. Do not begin phase 3 until explicitly requested.**

### Original release plan

Full brief: https://claude.ai/artifact/CHmqcPbhHWEkQkzE4vbg9j. Twelve phases in three releases;
each ends with tests passing, then **stop and report**.

| Phase | What                                                                   | Status                                  |
| ----- | ---------------------------------------------------------------------- | --------------------------------------- |
| 0     | Setup: repo, CI, schemas, content checker                              | Done                                    |
| 1     | Board explorer: 3D Uno, clickable parts **and individual header pins** | Done                                    |
| 2     | Datasheet library and written part cards (+ pin cards), PDF viewer     | **Done, awaiting owner review**         |
| 3     | Ask (RAG over the project's datasheets; core feature, not optional)    | **Paused until after phase 11**         |
| 4     | Chip explorer: ATmega328P blocks, registers, bits                      | **Done, awaiting owner review**         |
| 5     | Simulation: avr8js in a worker, precompiled demos                      | **Done, awaiting owner review**         |
| 6     | Live tracer: blocks light up as code runs                              | **Done, awaiting owner review**         |
| 7     | Guided tours, release 1                                                | **Done, awaiting owner review and tag** |
| 8     | Logic lab core: Verilog editor, Yosys, DigitalJS circuit, waveforms    | **Done, awaiting owner review**         |
| 9     | Build-the-peripheral lessons, release 2                                | **Done, awaiting owner review and tag** |
| 10    | In-browser compiling (avr-gcc built to WebAssembly)                    | **Done, awaiting owner review**         |
| 11    | Pico (11a); FPGA view, installable app, release 3 (11b)                | **Done, awaiting review and tag**       |

### Lab layout refresh (23 Nov 2026)

The owner asked for an easier, roomier microcontroller lab with more character, and settled the
design in a two-round interview (scope: the microcontroller lab only, both boards; the owner will
give their own directions for the other labs). Decisions:

- The board is the page. The parts list became a drawer (always starts closed); the
  right panel appears only for a part, a pin, a tour or the tour list, and closes with × or Escape.
  On narrow screens both cover the board, and the right panel is a sheet on phones.
- Tours left the header. The lab's Tours button (and T) opens "Tours of the Uno/Pico" in the right
  panel, replacing the welcome card; the Tours page stays as "Tours and lessons", linked from the
  home page and the list.
- The code panel stays under the board (not on the left, so tours keep code, board and step text
  visible together) with three heights, a drag handle, Taller/Smaller, and Code as the first tab.
  Height and tab are remembered. Tours open it and restore the learner's height afterwards.
- Shortcuts P, T and ` (never while typing); Escape closes one layer at a time.
- Personality within the existing design system: an instrument-style run bar (status light,
  readout). No new colours, typefaces or dependencies.
- Later the same day the left rail and the hidden code panel's bar gave way to two floating
  buttons on the board: Parts at its top left (the drawer now covers the board only) and Code at
  its bottom right (opens the code panel on the Code tab at its last height).
- The run bar folds into a ⋯ menu by the stage's width (container query), so it never wraps when
  the right panel is open.
- Follow-ups the same day: the speed buttons became one "Speed" dropdown (real time, slow motion,
  very slow, as fast as possible). The Uno's Code tab became editable by default, with edits
  running only once saved (second interview: one editor with the line features built in; Save
  and run compiles and keeps My sketch, asking before replacing a different one; drafts per
  program for the visit, Discard changes, a leave-page warning; read-only during tours and on the
  Pico). `SketchEditor.tsx` was replaced by `ProgramEditor.tsx`; the editor grows with its text so
  the panel is the one scroll area (axe's scrollable-region rule).
- Order-of-use bugs, found by scripted trial and error in the browser and then fixed: URL changes
  did not apply while a sketch ran (router transitions starved by per-frame updates; predates
  the redesign; `useTransitions={false}`); × and Escape could hide a running tour, leaving the
  code read-only with nothing on screen (now × exits, Escape never hides, and anything opened
  beside a tour sits under a tour bar); part cards and the tour list were unreachable during a
  tour; a reload, link or Back into a later step left it stuck (now it catches up); Back walked
  back into a finished tour (steps now replace history); the sketch picker showed the demo while
  My sketch was open; switching boards ended a tour silently and opened the tour list (now it
  asks, and each board gets a fresh page); the run bar folded into ⋯ beside the panel even at
  1440 px (now at 960 px, with short board names). Not checked: Safari, Firefox, the chip
  explorer's own tour panel, the logic lab and circuit projects.

Tests: unit 339 (mcu-lab rewritten for drawer, panel, shortcuts and first visit), e2e 146 (new
`lab-layout.spec.ts`; keyboard, board, tours, Pico and axe specs updated; axe also runs with every
panel open). Known failures that predate this work: the `/` (284 KB vs 250) and chip page (306 KB
vs 300) transfer budgets fail on the previous commit too; `/mcu` sits near its 650 KB limit and
passes or fails depending on whether the 3D files arrive in the 3 s window; the unit test
`circuit-budgets` can exceed its 5 s timeout when the whole suite runs in parallel (it passes on
its own in about 4.3 s).

Phase details ("Build" and "Done when") are in the brief's **Build plan** section.

## Decisions already made

- **3D:** Three.js via React Three Fiber + drei. The board is generated from Arduino's Eagle CAD
  file by `tools/build-board.ts` (no KiCad). Each component is drawn from its package type.
- **Sketches:** precompiled demo library (arduino-cli in CI); since phase 10 the learner's own
  sketch compiles in the browser with the same avr-gcc built to WebAssembly (`tools/compiler/`).
- **Licence:** MIT for code, CC BY-SA 4.0 for `content/`. The Arduino name/logo/credits are left
  off the 3D silkscreen (trademark).
- **Ask:** mandatory. RAG over the project's datasheets only, Transformers.js embeddings + keyword
  search, WebLLM for answers, passages-only fallback without WebGPU. Part/pin cards are pre-written,
  never generated live.
- **Docling is out** (needs model downloads from Hugging Face). Proposed instead: Mozilla's
  `pdfjs-dist` for both the in-app PDF viewer and offline per-page text extraction.

## Phase 2: what was done (21 Nov 2026, dev-container session)

Owner approvals: A (Arduino files + CAD replacement) yes; B (manufacturer datasheets) not now,
cite the schematic instead; C (pdfjs-dist) yes.

- **CAD replaced** with Arduino's official `A000066-cad-files.zip` (`tools/sources/arduino-uno-rev3e/`,
  provenance and SHA-256 in its `SOURCE.md`). The mirror's README, BOM, pick-and-place and photo
  were removed (Arduino publishes none of them). Rebuilt board: same 51 parts and positions, same
  outline, silkscreen and pin names. Differences: Arduino's bottom-side production test pads
  (package `TP-SP`, skipped by `build-board.ts` as non-components), the vias/traces reaching
  them, and **F1.1 now joins USBVCC** (the mirror file left the fuse's output unconnected).
- **Datasheets** (`content/datasheets/registry.json`, each with SHA-256): Arduino schematic and
  pinout are CC BY-SA, hosted in `public/datasheets/`. Microchip's ATmega328P datasheet
  (DS40002061B, 653 pages) is `link-only`; the local copy in `tools/sources/datasheets/` is
  gitignored (see `SOURCE.md` there).
- **pdfjs-dist 6.5.438** added (Mozilla maintainers, repo mozilla/pdf.js, no install scripts).
  It brings one new optional dependency, `@napi-rs/canvas` 1.1.1 (published by the napi-rs
  author, repo Brooooooklyn/canvas, no install-time scripts), a prebuilt native renderer that
  pdf.js uses only in Node. One platform binary is installed; the lockfile lists the other 11
  platforms. It never reaches the browser bundle, and our Node use (text extraction) does not need
  it. `npm audit`: 0 vulnerabilities; 306 installed packages (303 before); only `esbuild` has an
  install script.
- `npm run extract:datasheets` writes per-page text to `tools/.cache/datasheets/` and checks
  page count, hash and printed revision. With that cache, `check:content` verifies every quote is
  on its cited page (all 164 quotes pass).
- **Content**: 36 part cards (`content/parts/arduino-uno/`) and 30 pin cards
  (`content/pins/arduino-uno/`, new `PinCardMetaSchema`; one card can cover several header pins,
  e.g. GND x5). The board has **48** header pins, not 52 as noted before; all are covered. Every
  paragraph carries `[n]` markers; the checker enforces markers, unused citations, pin coverage
  and that part cards match their `parts.json` group. All cards are `status: draft`.
- **App**: citation markers and a sources list under each card. Hosted PDFs open in a lazy-loaded
  PDF.js dialog (`app/components/datasheet/DatasheetViewer.tsx`) at the cited page with the quote
  marked in gold; link-only sources open the official PDF at `#page=N` in a new tab.
- `parts.json`: the ferrite bead's part number `BLM21PG221SN1D` came only from the third-party
  BOM; replaced by the schematic's value `BLM21`. `LP2985-33DBVR` (U2) is in the official CAD
  value but not in the schematic PDF's text, so its card cites the schematic without a quote.

## Open items for the owner

Verified on 21 Nov 2026 in the rebuilt dev container: `npm audit signatures` clean (307
packages), `npm run test:e2e` 7/7, `npm run check` 41 unit tests and content OK.

1. **Link for the ATmega328P datasheet** (`https://docs.arduino.cc/resources/datasheets/…`) can't
   be opened from inside the container: click one ATmega328P source once on the Mac to confirm.
2. **Review the cards** and flip `status` to `checked` as you go. A few sentences explain general
   electronics (what a decoupling capacitor or ferrite bead does) without a manufacturer datasheet,
   because B was deferred; adding those datasheets later would let them cite properly.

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

## Design system (keep consistent)

- Colours: paper `#e9ece6`, panel `#f6f7f4`, ink `#17201d`, muted `#56605b`, line `#cdd3cc`, mat
  `#d7dcd6`, grid `#c3cac2`, ENIG gold `#c08a12` (text-safe `#7a5600`), gold wash `#f3e6c4`; a dark
  set exists. Board keeps its real soldermask teal.
- Type: Atkinson Hyperlegible Next for UI and reading; Atkinson Hyperlegible Mono only for real
  identifiers (refdes, part numbers, pin and register names).
- One bold move: gold selection (outline, footprint, pins and the wired-to chip leg); everything
  else quiet. Sentence case, no all-caps labels, no middle-dot meta strings.

## Environment notes

- Inside the dev container, network is limited to Anthropic, npm, GitHub and Sigstore's key
  metadata (see `.devcontainer/allowed-domains.txt`). Extra hosts for one run can only be allowed
  from the Mac, after the owner approves: `./scripts/devcontainer.sh firewall "host1 host2"`.
- Headless Chromium is built into the image, so `npm run test:e2e` and `npm audit signatures` run
  inside the container. After a Playwright upgrade the image must be rebuilt.
- `node_modules` in the container is a Docker volume (Linux binaries), separate from the Mac's.
