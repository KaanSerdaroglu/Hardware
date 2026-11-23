# Hardware Explorer: the project in detail

The single reference for anyone (or any AI agent) working on this repository: what the app does,
how each part is built, which technologies it uses and why, what was deliberately left out, and
where to change things.

> **Keep this file current.** Every change that adds, removes or changes a feature, a technology,
> a build step, a content rule or a known limitation updates this file in the same commit. If you
> are an agent: read this file first, and edit the matching section before you finish a task.
> `docs/simulation-differences.md` is its companion for anything where a simulation differs from
> real hardware.

For a new LLM session, read [SESSION-TRANSFER.md](SESSION-TRANSFER.md) for the current circuit
phase, owner preferences, remaining work and verification baseline.

State as of **22 Nov 2026**: all twelve planned phases are done except Ask (phase 3), which is
paused. Releases: 1 (microcontroller lab), 2 (logic lab), 3 (compiler, Raspberry Pi Pico, FPGA
view, installable). Tags are created by the owner. The original project brief is
<https://claude.ai/artifact/CHmqcPbhHWEkQkzE4vbg9j>; the history of every phase, with its
decisions, is in `docs/HANDOFF.md`.

---

## Contents

1. [What the app is](#1-what-the-app-is)
2. [Working rules](#2-working-rules)
3. [Repository map](#3-repository-map)
4. [Technologies](#4-technologies)
5. [App architecture](#5-app-architecture)
6. [Content and citations](#6-content-and-citations)
7. [The microcontroller lab](#7-the-microcontroller-lab)
8. [Simulation](#8-simulation)
9. [Demo programs and their builds](#9-demo-programs-and-their-builds)
10. [The in-browser compiler](#10-the-in-browser-compiler)
11. [Guided tours](#11-guided-tours)
12. [The logic lab](#12-the-logic-lab)
13. [The FPGA view](#13-the-fpga-view)
14. [Ask (paused)](#14-ask-paused)
15. [Offline use and installing](#15-offline-use-and-installing)
16. [Licences page](#16-licences-page)
17. [Design system and accessibility](#17-design-system-and-accessibility)
18. [Generated files and reproducibility](#18-generated-files-and-reproducibility)
19. [Testing](#19-testing)
20. [CI and deployment](#20-ci-and-deployment)
21. [Development environment](#21-development-environment)
22. [Left out, limitations and ideas](#22-left-out-limitations-and-ideas)
23. [Open items for the owner](#23-open-items-for-the-owner)
24. [How to make common changes](#24-how-to-make-common-changes)

---

## 1. What the app is

A free, open-source, browser-only learning tool about how hardware works on the inside. There is
no server: everything (3D board, simulators, compiler, synthesis, place and route) runs in the
learner's browser, from a static site.

| Area                                   | Route                                          | What the learner does                                                                                                                                                                                                                                                                |
| -------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Home                                   | `#/`                                           | Picks a board or the logic lab.                                                                                                                                                                                                                                                      |
| Microcontroller lab, Arduino Uno       | `#/mcu`                                        | Clicks parts and individual pins of a 3D Arduino Uno Rev3, reads cited cards, runs demos or their own program on a simulated ATmega328P, steps through code line by line, watches pins and registers, uses a serial monitor and logic analyser, edits and compiles their own sketch. |
| Chip explorer, ATmega328P              | `#/mcu/chip/atmega328p`                        | Opens the chip: blocks, every register bit, pins, live state while code runs, two reading levels.                                                                                                                                                                                    |
| Microcontroller lab, Raspberry Pi Pico | `#/pico`                                       | The same for a Raspberry Pi Pico (RP2040), with five precompiled demos.                                                                                                                                                                                                              |
| Chip explorer, RP2040                  | `#/pico/chip/rp2040`                           | The RP2040's blocks, the registers the demos use, its 56 pins.                                                                                                                                                                                                                       |
| Guided tours                           | `#/tours`, `?tour=<id>&step=<n>` on a lab page | Step-by-step tours that drive the labs (five tours).                                                                                                                                                                                                                                 |
| Logic lab                              | `#/logic?module=<id>`, `#/logic?lesson=<id>`   | Writes Verilog, sees the circuit Yosys makes, clocks it, reads waveforms, rebuilds chip peripherals in lessons, places a module on an iCE40 FPGA.                                                                                                                                    |
| Ask                                    | `#/ask`                                        | Paused and hidden (see section 14).                                                                                                                                                                                                                                                  |
| Licences                               | `#/licences`                                   | Every package and content source in the build, with licence texts.                                                                                                                                                                                                                   |

Audience: curious learners, hobbyists and students. Every explanation is tied to the page of a
datasheet (or a schematic or source file) it came from.

### Circuit projects (extension phase 7, 23 Nov 2026)

**Circuit projects** in the main navigation opens `#/circuits`, a saved Uno circuit editor with
a lazy-loaded 3D assembly and equivalent form controls. Explore selects objects/terminals;
Arrange previews movement and whole-part breadboard snapping; Wire previews named endpoints
before connecting them. Undoable placement, rotation, wire bends/colors, top/underside views,
whole-circuit fitting and selected-object focusing are available. Phase 4 runs basic resistive
electrical circuits coupled to the Uno; Phase 5 adds grounded-emitter NPN switching; Phase 6 makes
the virtual UART terminal communicate through its wires; Phase 7 adds six guided lessons with live
goal checks, a "How this simulator works" section, accessibility coverage and budgets. The existing
explorers' simulation and serial monitors are unchanged.

- `app/schemas/circuit.ts`: strict version 1 JSON format, stable IDs, versioned component
  definitions, parameters, parent-relative poses, wire endpoints/color/bends, insertions, program.
  Bounds: one Uno, 64 components, 512 wires, 512 insertions, 32 bends per wire, 1 MB serialized
  project, 150 KB HEX text and optional 100 KB source. These are editor/storage limits, not
  validated solver capacity. Uploaded program data must fit the Uno's existing 32 KB HEX parser.
- `app/lib/circuit/catalog.ts`: named terminals, Uno header IDs and copper nets from the existing
  official-CAD board model; a software-defined breadboard v1 with 30 rows of two five-hole strips
  and four isolated continuous 25-hole rails. Other parts currently have logical terminal names,
  not calibrated package geometry. Resistors/semiconductors do not merge their terminals.
- `app/lib/circuit/project.ts`: structural validation and deterministic fixed-contact net
  compilation. Explicit wires and insertion bindings join groups; crossings and layout do not.
  A physical terminal accepts one wire or lead; explicit junctions allow branches. Unknown
  fields, versions, endpoints, stale bundled checksums and invalid HEX are rejected visibly.
- `app/lib/circuit/session.ts`: validated atomic edits, separate electrical/layout revisions,
  coordinator pause hook for electrical edits, parent-relative breadboard movement, deletion
  cleanup, 50-edit undo/redo and autosave. Revision numbers remain monotonic across undo/redo.
  `localStorage` key: `hardware-explorer:circuit:v1`. Errors preserve the current draft; corrupt
  saved data and detected other-tab changes block overwrite pending explicit replacement.
  Browser storage has no atomic cross-tab compare-and-swap: simultaneous writes in the narrow
  read/write interval remain a limitation. Export files remain the portable backup mechanism.
- `app/lib/circuit/geometry.ts`: stable local/world terminal coordinates, component bounds,
  wire paths, whole-part snapping and legacy placement diagnostics. Every inserted lead must
  align with an available hole for a new snap. Parent rotation uses the same transform as the
  scene, and moving an assembly never changes its existing connections. Preview application
  checks the original revision to reject stale edits. New components spawn beside the assembly.
- `app/components/circuit/`: Explore/Arrange/Wire controls, preview/apply/cancel, generated
  component visuals and the existing Uno PCB/package renderer. The 400 breadboard contacts are
  instanced per board. Terminal clicks and named forms share the same transactional model.
  Empty-space camera gestures stay separate from Arrange drags. The floor grid is one-sided,
  underside lighting is provided, and framing includes component bounds and wire routes.
  WebGL loading/context failures display recovery instructions while retaining form controls.
  The desktop workspace puts Run/Pause/Step and example controls above the assembly, with a
  scrolling tools panel alongside it. Components are open initially; wires, individual insertions,
  connection inspection, saved programs and project files use native keyboard-accessible disclosures.
  Undo/Redo, export, autosave status and recovery actions remain visible in the page header.
  Wheel and trackpad-pinch zoom use the same pointer-centered camera dolly: normalized pixel/line/page
  deltas, about 5% distance change per 100 pixels, and a ±120-pixel per-event cap. The lens stays fixed;
  +/− buttons provide reversible 15% distance steps. Touch dolly sensitivity is also reduced. Camera
  distance is bounded (12–100,000 scene units), reduced-motion preferences suppress interpolation,
  and resizing preserves the chosen view; Fit circuit explicitly restores whole-assembly framing.
- `app/lib/circuit/modelSources.ts`: in-app provenance and manufacturer reference-page links.
  Added shapes are generated illustrations, not manufacturer meshes. Formed-lead footprints
  are explicit software definitions, not a claim that every real variant fits identically.
- `app/routes/CircuitProjectPage.tsx`: keyboard-accessible form controls, wire preview/list,
  insertion list, contact map with equivalent named-terminal inspector, program upload, recovery
  exports and persistent edit/storage diagnostics with correction hints and resolved history.
  Undo history and resolved messages last for this page session; project contents persist.
  Desktop zoom, resize preservation, keyboard controls and light/dark accessibility regressions are
  covered by `tests/e2e/circuit-camera.spec.ts`; the existing circuit workflows exercise the folded
  tool sections.

Saving preserves project contents, not processor state. Uploaded HEX contents and optional source
are embedded; bundled images use an ID plus checked manifest hash. Restoring starts stopped.
Wire bends/colors have form controls and are displayed in 3D; source editing remains outside this
page. Independent movement of inserted parts is blocked until unplugged; explicit insertion
previews can rebind a whole part. Legacy Phase 2 logical bindings remain intact and receive visible
placement warnings if incomplete or misaligned. Body collisions, lead flex and wire tension are
not modeled. Diagnostics cover placement/edit/import/storage problems and supported electrical
fault checks, with correction hints and resolved history. Wire endpoints follow terminals; bend coordinates stay in world
space. Uncommitted previews never enter autosave/export or the undo stack.

The electrical coordinator lives in `app/lib/circuit/electrical/`: `client.ts` owns worker lifecycle,
generation checks and verified program loading; `worker.ts` bounds execution work; `runner.ts`
couples real Uno instructions to GPIO transitions and delayed ADC samples; `network.ts` adapts
project nets to versioned teaching profiles; `solver.ts` is shared with the Phase 1 harness.
`npn.ts` defines the conservative grounded-emitter switching profile and its operating-point checks.
`uart.ts` is the wired UART bridge: `McuUart` exclusively owns USART0 (its byte callbacks and UDR0/
UCSR0A hooks), `LineTransmitter` schedules frame levels at simulated cycles, `LineReceiver` samples
solved net levels with three-sample majority, and `CycleQueue` keeps every UART action at absolute
cycles behind one avr8js clock event. The network adds the terminal's 100 Ω TX driver (Unknown when
its GND is not on circuit ground) and the idle USB-serial chip's RN4 1 kΩ branch on D0.
The network includes both base/emitter and collector/emitter KCL branches, sums emitter current for
display, and counts both independent branches toward capacity and supply-current accounting.
`inputValidity.ts` tracks partially unknown port reads through immediate masks and interrupt
save/restore without altering interrupt timing. `pins.ts` derives supported header mapping directly
from official CAD nets, excluding RESET/PC6. Unused breadboard contacts do not consume solver capacity.

`CircuitSimulation.tsx` provides Run/Pause/Step/Reset, live buttons and saved pot positions, voltage
and signed-current tables, LED glow, a bounded digital trace, persistent simulation diagnostics,
thirteen examples, including normal and weak-base-drive NPN switches, four UART circuits, a
reversed LED and a floating button input, and
`CircuitTerminal.tsx`, one panel per UART terminal (wiring/USART0 status, transcript, Send with line
ending, Clear).
`content/circuit/electrical.json` contains model assumptions and revisioned
source-page links, checked by `ElectricalProfilesSchema` during content validation. The ADC example
is a small generated AVR assembly fixture embedded as portable HEX/source; it does not use Serial.

Electrical edits pause before worker configuration and preserve CPU state; program changes,
imports, New and Reset restart it. Layout changes leave execution untouched. Pot position edits
are saved and undoable live interactions; resistance changes still pause. Buttons and CPU state
are transient. Serial reaches the firmware only through the wired terminal's TX line and is read
only from its RX line; the worker has no direct serial command. See [Phase 4](circuit-phase4.md) for the
basic envelope, source verification, numerical tolerances and visual test steps.
[Phase 5](circuit-phase5.md) adds NPN state/VBE/VCE/power readings, current/power envelope checks,
terminal diagnostics and a cited onsemi 2N3904 switching reference. The generated model is not a
manufacturer SPICE model; limited base drive is an approximate switch estimate, not amplifier
validation. Floating transistor operating points stop explicitly, without synthetic leakage.
[Phase 6](circuit-phase6.md) adds wired UART: the terminal specification, USART0 envelope
(async 5–8 bits, parity, 1/2 stop, U2X; FE0/DOR0/UPE0 and a two-character FIFO), pin ownership,
UART diagnostics, examples and the USB-serial (RN4) model. Tests: `tests/unit/circuit-uart.test.ts`
and `tests/e2e/circuit-uart.spec.ts`.
[Phase 7](circuit-phase7.md) adds guided lessons: `content/circuit/lessons/*.json` (schema
`app/schemas/circuitLesson.ts`, validated by `check:content`), loaded and evaluated by
`app/lib/circuit/lessons.ts` and shown by `CircuitLessonPanel.tsx` at
`#/circuits?lesson=<id>&step=<n>`, also listed on the Tours page. Steps load example circuits and
declare checks (current, voltage, finding, NPN state, transcript, ADC, glow, parameter, pressed)
that latch and unlock Next; they are exercise goals shown only in the panel, never diagnostics.
Finished lessons are kept per browser (`hardware-explorer:circuit-lessons-done`). Budgets:
`/circuits` transfer ≤ 350 KB, a worker throughput floor and a long-run resource test.

Tests: `tests/unit/circuit-project.test.ts` covers topology, occupancy, transactions, revisions and
persistence; `circuit-geometry.test.ts` covers transforms, snapping and stale previews.
`tests/e2e/circuit-project.spec.ts` exercises editing, recovery and mobile accessibility;
`circuit-assembly.spec.ts` exercises actual terminal picking, camera/drag separation, fitting,
wire attachment, automatic snapping and graphics fallback. See
[phase 3 visual verification and model references](circuit-phase3.md), the
[approved delivery plan](circuit-workspace-plan.md) and [phase 1 feasibility results](circuit-phase1.md).

---

## 2. Working rules

These come from the owner and are in `CLAUDE.md`; they still apply now that several people work
on the project.

- **Never commit or push** on the owner's behalf unless the team's process says otherwise; the owner
  tests and commits.
- **Before downloading anything** (npm/pip packages, datasheets, files, images), list every item
  and its source and get approval. Official sources only (manufacturers, Arduino, Raspberry Pi, a
  project's own maintainers). No third-party mirrors.
- **Before adding a dependency**: official publisher and repository, no install-time scripts unless
  explained, `npm audit` and `npm audit signatures` clean, read the full source of small packages.
  Prefer a small helper over a package. Pin exact versions (`--save-exact`).
- **Every explanation shown to learners cites a source page**; `npm run check:content` enforces
  it. Board facts cite the board maker's schematic or pinout.
- **Design**: follow the design system (section 17). Quiet and distinctive; no generic SaaS-card
  look, no all-caps labels, no decorative motion.
- **Simulation differences** from real hardware are recorded in `docs/simulation-differences.md`.
- **Skills and commits**: never install an agent skill without approval; scan it first with
  `scripts/check-skills.sh`. Agents never touch `.git/hooks`, `.git/config` or `core.hooksPath`
  and name changes to files that run on the owner's Mac. Owners install the commit guard
  (`scripts/install-commit-guard.sh`, on the Mac; source `scripts/guard/pre-commit`), which stops
  commits that add skills, change host-run files, hide characters, or when git config could run
  commands. Details: `docs/devcontainer.md`, "Skills and commits".
- Phases were built one at a time with a grilling session (clarifying questions) before each; that
  process is how decisions in `docs/HANDOFF.md` were made.

---

## 3. Repository map

```text
app/                 the React + TypeScript single-page app
  main.tsx           entry; registers the service worker in production builds
  App.tsx            routes (lazy-loaded pages)
  styles.css         all app styles (design tokens on :root, dark set by media query)
  routes/            pages: Home, McuLab (Uno and Pico), Chip, Tours, LogicLab, Ask, Licences, NotFound
  components/
    board/           2D board drawing; three/ = the 3D scene (React Three Fiber)
    mcu/             lab layout pieces: viewport, parts list, part and pin cards, card body
    chip/            chip explorer: block diagram, pinout, block/register/pin panels
    sim/             run bar, strip (code, serial, events, logic analyser), program editor, parts tray
    tour/            tour provider (drives the app), tour panel, tour list (TourShelf)
    logic/           circuit view (DigitalJS), strip, waveforms, lessons, compare view, FPGA panel
    datasheet/       PDF.js viewer dialog
    ask/             Ask settings (paused feature)
    CodeEditor.tsx   CodeMirror 6 editor shared by the logic lab (Verilog) and Code tab (C++)
  lib/
    board.ts         board model built from board.json + parts.json
    lab.ts           the lab kit: one description per board (Uno, Pico) that the shared UI reads
    chips.ts, chipPins.ts, partCards.ts, pinCards.ts, sketches.ts, tours.ts, datasheets.ts,
    citations.ts, quoteMatch.ts, frontmatter.ts, features.ts
    sim/             Uno simulator (avr8js), engine, worker, session, tracer, protocol
    pico/            Pico simulator (rp2040js), worker, board model, demos, tracer profile
    compile/         in-browser avr-gcc: worker, toolchain runner, ELF/DWARF readers, .ino → C++
    logic/           Yosys worker and client, DigitalJS driver, diagnostics, lessons
    fpga/            iCE40 flow, nextpnr worker and client, HX1K TQ144 pin table
    ask/             Ask search and answer providers (paused)
  schemas/           zod schemas for every content type
content/             teaching content, validated by check:content (CC BY-SA 4.0)
  boards/<board>/    board.json (generated geometry) + parts.json (hand-written grouping)
  parts/<board>/     part cards (Markdown + YAML front matter)
  pins/<board>/      pin cards
  chips/             chip models (atmega328p.json, rp2040.json)
  datasheets/        registry.json: every cited document, licence, hash
  sketches/          Uno demos (.ino + meta.json) and their build manifest
  pico/sketches/     Pico demos (.c/.pio + meta.json) and their build manifest
  lessons/           guided tours (JSON)
  logic/             starters, messages, build-the-peripheral lessons
  code-sources.json  citable source trees (Arduino AVR core 1.8.8, Yosys manual 0.70)
  ask/               Ask's 40 test questions
public/              static files served as-is
  sketches/          compiled Uno demos (.hex); pico/ = Pico demos, boot ROM and its licence
  compiler/          avr-gcc as WebAssembly, sysroot, manifest, licences
  datasheets/        hosted (redistributable) PDFs
  models/            Pico 3D model (glb); Ask models (gitignored)
  icons/, manifest.webmanifest, sw.js, favicon.svg
tools/               offline pipelines (Node/TypeScript, Bash, Python for Ask)
  vite/              Vite plugins: licences collection, FPGA trimming
  compiler/          build.sh: GCC + binutils → WebAssembly
  pico/              setup-pico.sh, boot ROM patch and stub, README
  sketches/          setup-arduino.sh
  sources/           committed source material (Arduino CAD, Yosys docs) and SOURCE.md notes
  ask/               Python: chunking, embedding, index, evaluation
  lib/               validate-content.ts (the content checker), datasheet-text.ts
tests/
  unit/              Vitest (jsdom by default; Node for compiler/simulator tests)
  e2e/               Playwright (Chromium) incl. axe accessibility and size budgets
  fixtures/          small content trees for checker tests
docs/                this file, HANDOFF, SESSION-TRANSFER, simulation-differences, ask, devcontainer,
                     release-notes/
.devcontainer/       Docker image, firewall allowlist; scripts/devcontainer.sh drives it
scripts/             devcontainer.sh; check-skills.sh (skill review); guard/pre-commit and
                     install-commit-guard.sh (commit guard, installed outside the folder)
.github/workflows/   ci.yml, compiler.yml, deploy.yml
```

---

## 4. Technologies

### In the browser

| Technology                                                                   | Version         | Used for                                                                          |
| ---------------------------------------------------------------------------- | --------------- | --------------------------------------------------------------------------------- |
| React                                                                        | 19              | UI; state kept in the URL where it should survive a reload or link                |
| React Router (HashRouter)                                                    | 8               | routes that work on GitHub Pages without rewrites                                 |
| TypeScript                                                                   | 6               | everything, strict                                                                |
| Vite (Rolldown)                                                              | 8               | dev server and build; module workers                                              |
| zod                                                                          | 4               | content schemas (checked at build time by the checker, not parsed in the browser) |
| three.js + React Three Fiber + drei                                          | 0.187 / 9 / 10  | 3D boards (camera controls, environment, grid, text)                              |
| avr8js                                                                       | 0.21.1          | ATmega328P simulator (CPU and peripherals)                                        |
| rp2040js                                                                     | 1.4.2           | RP2040 simulator (CPU and peripherals)                                            |
| @wokwi/elements (+ lit)                                                      | 1.9.2           | LED, pushbutton and potentiometer in the parts tray                               |
| pdfjs-dist                                                                   | 6.5             | datasheet viewer; offline page-text extraction for quote checks                   |
| CodeMirror 6                                                                 | 6.x             | Verilog and C++ editors (legacy modes for highlighting)                           |
| @yowasp/yosys                                                                | 0.70.1258       | Verilog synthesis, WebAssembly in a worker                                        |
| digitaljs + yosys2digitaljs                                                  | 0.14.2 / 0.10.3 | interactive circuit drawing and simulation                                        |
| @yowasp/nextpnr-ice40                                                        | 0.12.0-dev.870  | FPGA place and route (iCE40 HX1K), WebAssembly in a worker                        |
| nextpnr-viewer                                                               | 0.9.5           | drawing the placed design on the FPGA fabric                                      |
| avr-gcc 7.3.0 + binutils 2.26                                                | built by us     | the in-browser compiler (WebAssembly, Emscripten 6.0.13)                          |
| Atkinson Hyperlegible Next / Mono                                            | fontsource 5    | typefaces                                                                         |
| onnxruntime-web, @huggingface/tokenizers, @mlc-ai/web-llm, @anthropic-ai/sdk | pinned          | Ask (paused)                                                                      |

### Offline tooling

| Technology                                                                  | Used for                                                   |
| --------------------------------------------------------------------------- | ---------------------------------------------------------- |
| tsx scripts (`tools/*.ts`)                                                  | content checker, board/sketch/compiler/Pico/FPGA builds    |
| arduino-cli 1.5.1 + `arduino:avr@1.8.8` (avr-gcc 7.3.0-atmel3.6.1-arduino7) | building the Uno demos and the compiler's precompiled core |
| Emscripten (emsdk 6.0.13)                                                   | building avr-gcc and binutils to WebAssembly               |
| Arm GNU Toolchain 15.2.Rel1, CMake 4.5.1, pico-sdk 2.3.1                    | building the Pico demos and boot ROM                       |
| occt-import-js 0.0.23 (dev only)                                            | converting Raspberry Pi's STEP model to glTF               |
| fast-xml-parser (dev)                                                       | reading Arduino's Eagle board file                         |
| Python 3.11 + onnxruntime, tokenizers, numpy                                | Ask's index pipeline (paused)                              |

### Testing and quality

Vitest 5 (+ Testing Library, jsdom), Playwright 1.65 (Chromium only), @axe-core/playwright 4.13,
ESLint 10 (typescript-eslint, react-hooks, react-refresh), Prettier 3.

---

## 5. App architecture

### Pages and loading

- `app/App.tsx` lazy-loads every page except Home and Tours. Heavy parts load later still: the 3D
  scene with the board view, PDF.js with the first opened source, DigitalJS with the first
  circuit, CodeMirror with the editor, the compiler on first compile, nextpnr on first placement,
  nextpnr-viewer with the FPGA tab.
- `app/components/Layout.tsx`: header (Microcontroller lab, Logic lab, Circuit projects), skip
  link, footer. The Tours page (`#/tours`, "Tours and lessons") is no longer in the header: it is
  linked from the home page and from the lab's tour list.
  `SimProvider` and `TourProvider` wrap the routes.
- **State in the URL**: selected part/pin (`?part=`, `?pin=REFDES.PAD`), chip selection
  (`?block=`, `?register=`, `?pin=<package number>`, `?view=pinout`), running demo
  (`?sketch=`), tour (`?tour=`, `?step=`), logic module (`?module=`, `?lesson=`).
  `app/lib/sim/params.ts` (`keepSim`, `useSimLink`) keeps the demo and tour across navigation.
- **URL changes apply at once**: `<HashRouter useTransitions={false}>` (`app/main.tsx`). With the
  router's default, each URL change is a low-priority React transition, and the simulator's
  per-frame updates kept restarting it: while a sketch ran, picking another sketch or starting a
  tour changed the URL but not the page until Pause. Keep it off.
- **Browser storage** (localStorage, every access wrapped; the app works without it):
  `hardware-explorer:welcomed`, `:tour-suggestions`, `:dock-size`, `:dock-tab`, `:reading-level`,
  `:board-view`,
  `:my-sketch`, `:logic:<module id>`, `:lesson:<lesson id>`, and Ask's settings.

### The lab kit (`app/lib/lab.ts`)

The Uno and the Pico share every lab component. A `Lab` object per board says what differs: its
route base (`/mcu`, `/pico`), board model, chip id, demo list, how demos start (watched pins,
analog voltages), chip pin ↔ header pin and label maps, whether it can compile in the browser
(Uno only), whether it traces interrupt events (Uno only), serial speed (9600 / 115200) and file
types for "your own program". `useLab()` picks it from the route; `labOfBoard()` from a tour's
board.

### Workers

| Worker               | File                                    | Runs                                       |
| -------------------- | --------------------------------------- | ------------------------------------------ |
| Uno simulator        | `app/lib/sim/worker.ts`                 | `Engine` + `Uno` (avr8js)                  |
| Pico simulator       | `app/lib/pico/worker.ts`                | `Engine` + `Pico` (rp2040js)               |
| Compiler             | `app/lib/compile/compiler.worker.ts`    | cc1plus, as, ld (WebAssembly)              |
| Yosys                | `app/lib/logic/yosys.worker.ts`         | synthesis for DigitalJS, and `synth_ice40` |
| nextpnr              | `app/lib/fpga/fpga.worker.ts`           | place and route for the HX1K               |
| Ask's local model    | `app/lib/ask/providers/local.worker.ts` | WebLLM (paused)                            |
| nextpnr-viewer's own | inside the package                      | renders the fabric on an OffscreenCanvas   |

### Vite configuration (`vite.config.ts`)

- `cards()` plugin: content cards are imported with `?card`, split into data and body at build
  time, so the YAML parser never ships.
- `licences()` plugin (`tools/vite/licences.ts`): records every npm package whose code is in the
  build (page and workers) with its licence files into `third-party-licences.json`.
- `fpga()` plugin (`tools/vite/fpga.ts`, `enforce: 'pre'`): trims nextpnr to the HX1K and fixes
  nextpnr-viewer for minification (section 13).
- Aliases: DigitalJS's elkjs and jQuery UI dialog/theme are replaced by stubs
  (`app/lib/logic/stubs/`).
- `optimizeDeps.exclude`: `@yowasp/yosys`, `@yowasp/nextpnr-ice40`, `nextpnr-viewer` (they find their
  WebAssembly next to their own modules, which pre-bundling breaks).
- In the dev container, servers listen beyond the container's loopback; ports are published to the
  Mac's 127.0.0.1 only.

---

## 6. Content and citations

All teaching text lives in `content/` (CC BY-SA 4.0) and is validated by `npm run check:content`
(`tools/check-content.ts` → `tools/lib/validate-content.ts`), which also runs in `npm run check`
and CI.

### Documents (`content/datasheets/registry.json`)

| id                            | Document                                                  | Licence handling              |
| ----------------------------- | --------------------------------------------------------- | ----------------------------- |
| `arduino-uno-rev3-schematic`  | Arduino Uno Rev3 schematic                                | hosted (CC BY-SA)             |
| `arduino-uno-rev3-pinout`     | Arduino Uno Rev3 full pinout                              | hosted (CC BY-SA)             |
| `atmega328p`                  | Microchip ATmega48A…328P datasheet DS40002061B, 653 pages | link-only                     |
| `raspberry-pi-pico`           | Raspberry Pi Pico datasheet                               | link-only (CC BY-ND, 18 MB)   |
| `rp2040`                      | RP2040 datasheet, 615 pages                               | link-only (CC BY-ND, 7 MB)    |
| `raspberry-pi-pico-pinout`    | Pico pinout drawing                                       | link-only (no licence stated) |
| `raspberry-pi-pico-schematic` | Pico schematic from the open design files                 | hosted                        |

Each entry has a SHA-256, page count and (where printed) revision. Link-only PDFs are kept locally
in `tools/sources/datasheets/` (gitignored; `SOURCE.md` says where to get them) so their text can be
extracted. Code sources (`content/code-sources.json`) are the Arduino AVR core 1.8.8 and the Yosys
manual 0.70 (`tools/sources/yosys-docs/`), cited by file and line range.

### What the checker enforces

- Every content file matches its zod schema (`app/schemas/`).
- Every paragraph of a card, block text, tour step, lesson step or message has a `[n]` marker, and
  every citation is used.
- With `npm run extract:datasheets` run (text cached in `tools/.cache/datasheets/`), every quote is
  found on its cited page (letters and digits only, so line breaks and punctuation don't matter;
  `app/lib/quoteMatch.ts`), and page numbers exist. Code quotes are checked against the source tree.
- Chip registers: 8-bit (AVR) bit tables are compared with the datasheet's bit table, and 32-bit
  (RP2040) registers with the RP2040's "Bits / Description / Type / Reset" table: same bit ranges,
  names, access and reset values (`checkBitTable`, `checkWideBitTable`).
- Every bit of every register is explained exactly once; blocks and registers point at each other.
- Part cards match their group in `parts.json`; every header pin of a board has exactly one pin
  card; a part card with `chip:` has its pins compared with the board's CAD pin names.
- Demos: meta matches the source, the source matches the build manifest's hash, the `.hex` exists.
- Tours: parts, pins, blocks, registers, sketches and line numbers exist for the tour's board, and
  run-to-line targets are lines the chip stops on.
- Logic: every starter, lesson and message id is complete and cited.

### Card format

Markdown with YAML front matter (`id`, `board`, `name`, `refdes` or `pins`, `summary`, `status`,
`citations`), body paragraphs ending in `[n]`. `status` is `draft` until the owner reviews it and
sets `checked`. **Nearly everything is still `draft`.**

---

## 7. The microcontroller lab

`app/routes/McuLabPage.tsx` serves both boards. The board fills the page; everything else opens on
demand (lab layout refresh, 23 Nov 2026):

```text
run bar: board switch, sketch, Run, Reset/Step/+1 ms, Speed, readout, Tours       | right panel
[≡ Parts]                                                                          | (only when
             3D board (the parts drawer opens over it, below the run bar)         |  needed)
                                                                         [<> Code] |
code panel, when open: Code | Serial monitor | Events | Logic analyser             |
```

- **Parts button and drawer**: the ≡ Parts button floats at the board's top left (`.lab-board`);
  it (or P) opens the parts list over the board only, never over the run bar or code panel. It
  always starts closed, and Escape closes it and returns focus to the button. On narrow screens
  picking a part closes it.
- **Right panel** (`.lab-panel`): shown only for a selected part or pin, a running tour, or the tour
  list (`TourShelf`). Outside tours its × or Escape closes it. A running tour is never hidden: the
  panel shows its step, or what the learner opened beside it (a part or pin they picked, or the
  tour list with Tours/T) under a **tour bar** ("The Blink tour is on, at step 3 of 8", Back to the
  tour, Exit the tour); that aside lasts until the next step. On a tour step the × is "Close and
  exit the tour"; beside a tour it (and Escape) goes back to the step; Escape never ends a tour.
  Wide screens give it a
  368 px grid column; at 1100 px and below it covers the board, and on phones (720 px) it is a
  sheet over the lower part of the board.
- **Tours button** (or T) opens the tour list for the board on screen (beside a running tour, too);
  ending a tour in the lab goes back to it. The page is keyed by board (`McuLabPage` renders
  `McuLab key={lab.id}`), so switching boards starts with closed panels; during a tour the board
  switch asks first, since it ends the tour. The run bar names the boards "Uno" and "Pico" (their
  full names are the links' accessible names). A first visit on a wide screen opens on the list (unless tour suggestions are
  off); later visits open on the board alone.
- **Sources fold**: in the microcontroller lab (board page and chip explorer) every Sources list
  starts folded behind a "Sources" button with its count (`<details>`, so the keyboard and screen
  readers get it for free). `FoldSources` (`app/components/mcu/foldSources.ts`) is switched on by
  `McuLabPage` and `ChipPage`; the logic lab and circuit projects keep open lists. The numbered
  markers in the text still open each source directly.
- **Escape** closes one layer at a time: the datasheet viewer, the ⋯ menu, the parts drawer, the
  selection, then the panel. Single-key shortcuts (P, T, `) are ignored while typing
(`app/lib/shortcuts.ts`).
- **Run bar** (`RunBar.tsx`, shared with the chip explorer): takes `lead` (the board switch) and
  `tail` (Tours). The Speed dropdown sets how fast the simulated chip runs against a real one:
  real time (1×), slow motion (0.1×), very slow (0.01×), or as fast as possible. Run/Pause is the
  one dark button; a status light and a monospace readout show
  the simulated time. A container query on `.lab-stage` (960 px) folds the board switch, sketch
  picker, step buttons and speed into a ⋯ menu when the stage is narrow, including when the right
  panel sits beside a medium screen.

### Boards

|                 | Arduino Uno Rev3                                                                                                     | Raspberry Pi Pico Rev3                                                                                          |
| --------------- | -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Geometry source | Arduino's Eagle CAD (`tools/sources/arduino-uno-rev3e/`, CC BY-SA) → `npm run build:board`                           | Raspberry Pi's STEP model + schematic (open design files) → `npm run build:pico-board`                          |
| Drawn as        | procedural: PCB from outline, traces, vias, silkscreen (`PcbBase.tsx`); parts from package builders (`packages.tsx`) | the maker's own meshes: `public/models/raspberry-pi-pico.glb`, one node per refdes + `BOARD` (`ModelParts.tsx`) |
| Parts           | 51 parts in 36 groups                                                                                                | 13 groups (the model's larger parts; small passives aren't in it)                                               |
| Pins            | 48 header pins (power, digital, analog, ICSP×2, …), 30 pin cards                                                     | 40 pins (J0) + 3 debug pins (J2), 36 pin cards                                                                  |
| Nets            | full, from the CAD file                                                                                              | only those the schematic/datasheet text states (GPIO→RP2040 pad, RUN, SWD, VBUS, 3V3_EN, GND)                   |
| Live LEDs       | L, TX, RX, ON                                                                                                        | the LED on GP25 (`parts.json` → `leds`)                                                                         |

- `app/lib/board.ts` builds a `BoardModel` (groups, pins, nets, connections). Clicking a part
  selects its group; clicking the chip again opens the chip explorer. Pin cards show what a pin is
  wired to; supply rails are summarised.
- `BoardScene.tsx`: camera framing per selection (the view from before the first selection is
  kept, and clearing the selection, with × or Escape, glides back to it, or to the angled view if
  none was kept; Angled/Top/Bottom view pressed during a selection becomes the view to return to), full orbit above and below both boards, and
  angled/top/bottom view buttons. Angled view restores the starting framing; a lower fill light
  keeps undersides readable. Camera transitions respect reduced motion. A 2D `BoardDrawing`
  provides a fallback without WebGL; test hooks use `window.__hardwareExplorer`.
- Live view: header pin marks (gold high, grey low, ring for PWM) and LED glow, read every frame
  without React re-renders (`live.tsx`, `useBoardLive`).

### Chip explorer

`app/routes/ChipPage.tsx`, `app/components/chip/`. Block diagram (12-column grid from each block's
`layout`; pins on the die edge, crowded groups spread along the edge), pinout view, block list with
live states, side panel for a block, a register (bit strip, fields with access, reset and settings
tables, live value and changed bits) or a pin (where it goes on the board). Two reading levels
(Basics, In depth), remembered per browser.

|              | ATmega328P                                                        | RP2040                                                                          |
| ------------ | ----------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Blocks       | 18                                                                | 17                                                                              |
| Registers    | 73 (every 8/16-bit register the demos and Arduino start-up touch) | 18 (32-bit: SIO GPIO, GPIO25_CTRL, PWM slice 4, UART0, ADC, PIO0, timer alarms) |
| Pins         | 28 (DIP-28)                                                       | 57 entries for QFN-56 + pad                                                     |
| Package view | DIP-28 pinout                                                     | block diagram pins only (no QFN drawing)                                        |

### Code panel under the board

`SimStrip.tsx`, sized by `app/lib/sim/dock.ts`. Hidden, nothing of it shows but a floating
**Code** button at the board's bottom right, which opens it on the Code tab at the height it had
last (focus follows; × moves focus back to the button). Open, it is medium
(`clamp(220px, 34%, 340px)`) or tall (62 % of the stage): drag the top edge (it settles on the
nearest height, and dragging it right down hides it) or use its arrow keys; its × (or `) hides
it. The chip explorer shares this panel and its Code button. The height and the
last tab are remembered; a first visit starts on Code, medium on wide screens and hidden at 1100 px
and below. The editor opens it tall; a tour step opens a hidden panel to medium, and the end of the
tour puts back the height from before (neither is remembered).

Tabs, in order: Code (source with line numbers, breakpoints, Step line, "what this line
did"), Serial monitor (send box), Events (Uno only: rates, recent changes, "pause on" an interrupt), Logic analyser (up to 8
pins, 1 ms to 5 s windows, 5 s history, cursor, frequency and duty). Parts tray: Wokwi LED, button,
potentiometer for demos that need them (Uno).

---

## 8. Simulation

### Shared pieces (`app/lib/sim/`)

An isolated circuit-workspace feasibility harness lives in `tools/circuit/`. Run
`npm run check:circuit` to validate its numerical/UART cases and generate
`public/generated/circuit-feasibility.html`, a standalone visual report. It does not change the
production simulator or provide a circuit editor. Model equations, measured limits and visual
testing steps are in [`circuit-phase1.md`](circuit-phase1.md); provenance checks are in
[`circuit-phase1-sources.md`](circuit-phase1-sources.md).

- `Engine` runs a board against the wall clock at 1×, 0.1×, 0.01× or max, in slices capped at 25 ms
  (`MAX_SLICE_MS`), never holding the worker longer than a slice (a board too fast to simulate in real
  time runs slower than real time). Step one instruction or 1 ms, run to a line, step a line,
  breakpoints, "pause on" events. It takes a board factory and clock rate (`SimBoard` interface).
- `SimSession` (page side): owns the worker, keeps the latest frame, parses programs per board
  (`SessionBoard`: flash size, base address, boot ROM), sends the ROM once. One session per board
  for the whole visit (`SimProvider`), paused when leaving that board's lab.
- Frames (`constants.ts`): time, pins (mode, level, duty, PWM, edges), serial text, LEDs by name,
  traced register values, events.
- `Trace`: block states (from a per-chip `TraceProfile`: on-rules and active rules), changed bits,
  event rates, recent changes, 5 s waveforms, stop reports.

### Arduino Uno (`app/lib/sim/uno.ts`)

avr8js CPU with timers 0–2, ports B/C/D, USART0, ADC, SPI, TWI, EEPROM, watchdog. Interrupt flags
are counted by vector name (datasheet Table 12-6); interrupt entry spotted by the program counter.
All 73 modelled registers are read each frame (no side effects). Pin edges recorded with cycle
times (up to 2,000 per pin per frame, then a duty band).

### Raspberry Pi Pico (`app/lib/pico/pico.ts`)

rp2040js's `RP2040` with a simulation clock (125 MHz). The core runs instruction by instruction;
while it sleeps (WFE/WFI) time jumps to the next timer alarm or PIO step. PIO state machines are
stepped by us in simulated time (rp2040js ignores PIO clock dividers and runs PIO on its own
timer). The program starts at boot stage 2 in flash. UART0 is the serial monitor; ADC input 4 reads
a temperature the simulator sets (27 °C). A call into the boot ROM's left-out float routines stops
with the event `rom-float`. The boot ROM is built from Raspberry Pi's source (section 9).

Every known difference from the real boards is listed in `docs/simulation-differences.md`.

---

## 9. Demo programs and their builds

### Uno (`content/sketches/<id>/`)

Six demos: Blink (D13), Fade (D6, PWM), AnalogRead (A0 + potentiometer), Serial (hello and echo),
Button (D2 with pull-up), SPI send ("Hi"). `npm run build:sketches` compiles them with the pinned
arduino-cli (`npm run setup:arduino` installs it) using `-Og -fno-lto` (so lines keep their own
instructions) and writes `public/sketches/<id>.hex` plus `content/sketches/manifest.json` (hashes,
sizes, line tables read with `avr-objdump --dwarf=decodedline`).

### Pico (`content/pico/sketches/<id>/`)

Five demos in plain pico-sdk C: Blink (GP25 via SIO), Fade (PWM slice 4), Hello (UART0 with echo),
Temperature (ADC input 4), PIO blink (a PIO program with a divided clock). `npm run setup:pico`
fetches the Arm toolchain, CMake, pico-sdk, the boot ROM source and the STEP model, all hash-checked.
`npm run build:pico-sketches` builds:

- the **boot ROM** from `pico-bootrom-rp2040` tag b2, with two documented changes
  (`tools/pico/bootrom/`): the RP2040-only-licensed float files are swapped for a stub that
  breaks with `bkpt 0xf1`, and one `.type` line today's linker needs. Its BSD-3 licence ships
  beside it;
- the **demos** (`-Og -g -gdwarf-4`, pico-sdk's compiler floating point so they never call the
  missing ROM routines); the app's own ELF readers write the HEX and line tables, so no picotool.

---

## 10. The in-browser compiler

On the Uno the Code tab is always an editor (`ProgramEditor.tsx`, CodeMirror through the shared
`CodeEditor.tsx`), and edits run only once saved:

- **Drafts**: typing makes an unsaved draft of that program (`app/lib/compile/drafts.ts`, one per
  demo and one for My sketch, kept for the visit only). "Unsaved changes" and **Discard changes**
  show while there is one; the board keeps running the saved program, and leaving the page asks
  first. Switching sketches keeps the drafts.
- **Save and run** (or Ctrl/⌘+S, Ctrl/⌘+Enter) compiles in the browser; on success the text becomes
  My sketch (localStorage, `:my-sketch`) and runs. Saving a demo's text asks once if it would
  replace a different My sketch. A failed compile marks the lines with GCC's messages and leaves
  the running program alone.
- **Line features in the editor**: while the text is the running program, the line the chip
  reached is highlighted, line numbers set breakpoints (click, or F9 on the cursor's line), Step
  line runs to the next line, and "what this line did" shows above the code. They pause while
  there are unsaved changes. My sketch also offers **Back to the demo** and the `.hex` download.
- **Read-only** (`CodeView.tsx`, the accessible line list): during a tour ("Editing is off during
  a tour"), on the Pico (precompiled programs), and while the editor itself loads.

Only on the Uno.

- **Toolchain** (`tools/compiler/build.sh`, README there): GCC 7.3.0 with Arduino's Atmel patch and
  Atmel binutils 2.26, configured as Arduino's toolchain-avr scripts do, built with emsdk 6.0.13 to
  `public/compiler/{cc1plus,as,ld}.{js,wasm}` (cc1plus.wasm 14 MB). No source patches of our own:
  configure answers, flags, and `-sEMULATE_FUNCTION_POINTER_CASTS` for as/ld. `--check` rebuilds
  and compares; the Compiler workflow runs it.
- **Sysroot** (`npm run build:compiler-sysroot`): headers (avr-libc for the ATmega328P only), libgcc,
  linker scripts, and Arduino's core and libraries (SPI, Wire, EEPROM, SoftwareSerial)
  precompiled natively with the demos' flags, packed into `sysroot.bin` with a manifest of hashes.
- **In the browser** (`app/lib/compile/`): `sketch.ts` turns the `.ino` into C++ like the Arduino
  tools (`#include <Arduino.h>`, prototypes, `#line`); `toolchain.ts` runs cc1plus, as and ld with
  the driver's arguments (from `avr-g++ -###`), each in a fresh WebAssembly instance; `elf.ts`
  writes Intel HEX and reads the DWARF line table. The worker checks every download's SHA-256.
- **Guarantee**: every demo compiled in the browser is byte-identical to its committed `.hex`
  (unit and e2e tests). Blink compiles in well under 10 s once loaded; the first compile downloads
  about 18 MB.

---

## 11. Guided tours

`content/lessons/*.json`, `TourProvider.tsx`, `TourPanel.tsx`. A tour names its board and demo;
each step has cited text and actions that drive the app through the URL: show a board part or pin,
open a chip block/register/pin, load a demo (or another demo mid-tour), run to a line, until an
interrupt, for a time, open a strip tab, watch pins. Steps can wait for the learner (press a
button, turn a potentiometer, send serial text). Focus moves to each step's title. Steps replace
each other in the browser history (and Exit replaces the last), so Back leaves the tour rather
than walking it. A step reached other than by Next (a reload, a link to a later step, Back to an
earlier one, "Back to this step") first catches up: the tour's demo loads afresh and the earlier
steps' simulation actions run again at full speed, without moving the page ("Getting the board
ready for step n…"); steps that waited for the learner are passed over.

Tours: Blink, Fade, Read a sensor, Hello Serial (Uno); Blink to PIO (Pico). A unit test runs
every tour's actions on the real simulated chip. In the lab, the Tours button opens the board's
tour list in the right panel (it replaced the welcome card); the "Tour suggestions" switch on the
Tours page stops the list opening by itself on a first visit and hides "Take the tour" links.

---

## 12. The logic lab

`app/routes/LogicLabPage.tsx`, `app/lib/logic/`, `app/components/logic/`.

- **Editor**: CodeMirror (Verilog), Ctrl/Cmd+Enter builds, edits saved per module, "Reset to
  original".
- **Synthesis**: Yosys in a worker (`read_verilog -sv; hierarchy -check -auto-top; proc;
opt_clean; check; opt; fsm; memory -nomap; wreduce -memx; opt -full`), converted by
  yosys2digitaljs. About 16 MB on first load.
- **Circuit**: DigitalJS with dagre layout, our controls (switches, number boxes, clock: Step,
  Run, 1–10 Hz), changes settled immediately, 128 samples of history; labelled for screen readers.
- **Strip**: inputs and outputs, waveforms (also as a table), messages (plain-English explanations
  for common mistakes from `content/logic/messages.json`, with Yosys's own words and the line
  marked), Compare (lessons), On an FPGA.
- **Starters**: gates, multiplexer, 4-bit adder, counter, traffic light, plus "My module".
- **Lessons** (`content/logic/lessons/`): Build Timer0's counter, Build Timer0's PWM output, Build
  the SPI shift register. Compare records a window of the real block running in avr8js and clocks
  the learner's module through the same ticks, marking every difference. The SPI waveform is drawn
  from the byte and SPI settings (avr8js doesn't move SCK/MOSI), labelled as drawn.
- Chip-explorer blocks link to their lessons and starters, and back.

---

## 13. The FPGA view

The logic lab's **On an FPGA** tab (`FpgaPanel.tsx`, `app/lib/fpga/`).

- Flow: Yosys `synth_ice40` (in the Yosys worker) → nextpnr-ice40 `--hx1k --package tq144` with no
  constraints (nextpnr picks pins) in its own worker → `readPlacement` turns the report and placed
  design into resources used / available, maximum clock speed and port → package pin.
- Pin numbers: nextpnr reports die sites; `app/lib/fpga/hx1k-tq144.json` maps them to TQ144 pins.
  It is generated by `npm run build:fpga-pins`, which constrains a one-pin design to each of the 144
  pins and records the site nextpnr uses (96 user I/O).
- Drawing: nextpnr-viewer on an OffscreenCanvas, coloured from our tokens, its wire-list sidebar
  hidden by CSS; our tables are the accessible equivalent.
- **Build-time trimming** (`tools/vite/fpga.ts`): the package's loader fetched 230 MB (every iCE40
  database). The plugin replaces it with one archive of only `ice40/chipdb-1k.bin` (made at build
  from the pinned package, SHA-256 checked), rewrites the tools' fallback loaders so Vite doesn't
  ship the whole folder, drops the viewer's seven other device drawings, and passes the viewer's
  renderer class by its real name (minification renamed it). Each replacement checks the exact code
  it replaces. First placement downloads about 12 MB.

---

## 14. Ask (paused)

Ask answers questions from the project's datasheets only, with citations (`docs/ask.md`). It is
**paused and hidden** (`ASK_ENABLED = false` in `app/lib/features.ts`); its code stays.

- Python half (`tools/ask/`): chunking per page, embeddings (ONNX), int8 vectors + BM25 keywords
  into `public/ask/`, evaluation on 40 test questions, parity data.
- Browser half (`app/lib/ask/`, `AskPage.tsx`): meaning + keyword search fused by reciprocal rank,
  reranker, answer providers (WebLLM Qwen2.5 1.5B on WebGPU, Claude with the learner's key,
  OpenAI-compatible APIs, passages only); every answer must cite a passage or the passages are shown.
- Why paused: the best model pair found the right page in the top 5 for 29 of 40 questions (bar 36).
  No index is built (`public/ask/` is absent), models are gitignored, the parity and Ask e2e tests
  skip. Ideas: chunk by section, boost overview/pin pages, section titles in passages, a stronger
  embedder. The Pico and RP2040 datasheets should join the index when it resumes.

---

## 15. Offline use and installing

- `public/sw.js` (our own, registered only in production builds): navigations network-first with a
  cached copy; hashed `assets/` and the compiler's versioned files (`?v=<sha>`) cache-first;
  everything else from this site network-first. Other sites are untouched. After one visit the labs
  work offline, and the compiler and FPGA tools once they have been used.
- `public/manifest.webmanifest` + `public/icons/` (drawn from `favicon.svg` by `npm run build:icons`
  with Playwright's Chromium) + theme colours per scheme in `index.html`: browsers offer to install
  the app.

---

## 16. Licences page

`#/licences`: the content sources (boards, Pico boot ROM, code sources, datasheet terms), every npm
package in the build with its licence texts (from `third-party-licences.json`, written by the
licences plugin during `npm run build`, so empty in dev), and the compiler's components (GCC,
Binutils, GMP, MPFR, MPC, avr-libc, Arduino core, Emscripten) with their texts and a link to
`tools/compiler` as the source recipe (GPL).

---

## 17. Design system and accessibility

- **Colours** (`app/styles.css` tokens; dark set via `prefers-color-scheme`): paper `#e9ece6`,
  panel `#f6f7f4`, ink `#17201d`, muted `#56605b`, line `#cdd3cc`, mat `#d7dcd6`, gold `#c08a12`
  (text-safe `#7a5600`), gold wash `#f3e6c4`, error and code tokens. Boards keep their real colours
  (Uno teal, Pico green).
- **Type**: Atkinson Hyperlegible Next for reading and UI; the Mono only for real identifiers.
- **One bold move**: gold selection (outline, footprint, pins, the wired-to chip leg). Sentence
  case, no all-caps, no decorative motion; reduced motion respected.
- **Lab character** (bench instruments, not decoration): the run bar reads like an instrument
  panel (one dark Run/Pause, a status light green when running, the time in the Mono); the board's
  hidden parts come back through two quiet floating buttons, Parts and Code, at opposite corners. The only motion answers the learner:
  the drawer slides in 12 px and the code panel eases between heights (160 ms).
- **Accessibility**: WCAG 2.1 A/AA checked by axe in light and dark on every main view (e2e),
  keyboard paths tested, every canvas has a text equivalent (parts list, chip block list, FPGA
  tables), focus moves for tours and errors, phone widths without sideways scroll.

---

## 18. Generated files and reproducibility

| Committed output                                                                     | Made by                           | From                             | Check                         |
| ------------------------------------------------------------------------------------ | --------------------------------- | -------------------------------- | ----------------------------- |
| `content/boards/arduino-uno/board.json`                                              | `npm run build:board`             | Arduino Eagle file               | manual                        |
| `content/boards/raspberry-pi-pico/board.json`, `public/models/raspberry-pi-pico.glb` | `npm run build:pico-board`        | STEP model                       | `--check` (CI)                |
| `public/sketches/*.hex`, `content/sketches/manifest.json`                            | `npm run build:sketches`          | `.ino` + arduino-cli             | `--check` (CI)                |
| `public/sketches/pico/*`, `content/pico/sketches/manifest.json`                      | `npm run build:pico-sketches`     | `.c` + pico-sdk, boot ROM source | `--check` (CI)                |
| `public/compiler/{cc1plus,as,ld}.*`, `licences/`                                     | `npm run build:compiler` (~6 min) | GCC/binutils sources             | `--check` (Compiler workflow) |
| `public/compiler/sysroot.bin`, `manifest.json`, `licences.json`                      | `npm run build:compiler-sysroot`  | installed avr-gcc + arduino-cli  | `--check` (CI)                |
| `app/lib/fpga/hx1k-tq144.json`                                                       | `npm run build:fpga-pins`         | nextpnr itself                   | `--check` (CI)                |
| `public/icons/*.png`                                                                 | `npm run build:icons`             | `favicon.svg`                    | none                          |
| `public/ask/*` (not built)                                                           | `npm run ask:build`               | datasheets + models              | parity test                   |

Caches (gitignored) live in `tools/.cache/` (arduino, pico, compiler downloads, datasheet text, ask).
The compiler build works in `/tmp/hardware-explorer-compiler` for reproducible paths.

---

## 19. Testing

- `npm run check` = lint + types + unit tests + content check. Unit tests (Vitest, ~190):
  schemas and checker rules, board data, chip models, every demo's behaviour on the real `.hex`
  files, simulator core/lines/trace/session, every tour run on the real chip, the Pico simulator on
  the real demos and ROM, the compiler compiling every demo byte-identically in Node, `.ino`
  preprocessing, logic starters with real Yosys and DigitalJS, diagnostics, lessons (solutions
  match, skeletons don't), the FPGA flow, Ask search and parity (skipped without an index).
- `npm run test:e2e` (Playwright, Chromium; builds and serves the production site): board,
  chip explorer, simulation, tracer, tours, keyboard, lab layout (drag, tours and the code panel,
  phone sheets), state order (`state-order.spec.ts`: features stay reachable whatever order they
  were used in, while running, after a reload or Back), datasheet viewer, compiler (byte-identical in
  the browser, < 10 s, offline), Pico, logic lab, lessons, FPGA, install, axe on every main view
  in both schemes, and **size budgets** (home 250 KB, chip 300 KB, `/mcu` 650 KB, `/pico` 700 KB,
  logic 650 KB; compiler 20 MB and FPGA tools 13 MB counted including worker downloads). Local runs
  use 4 workers (`playwright.config.ts`); more starve the machine because each page runs a
  simulator, Yosys or the compiler.
- Safari and Firefox are checked by hand before a release.

---

## 20. CI and deployment

- `ci.yml` (push to main, PRs): lint, format, types, unit tests, content check, Arduino setup and
  `build:sketches --check`, `build:compiler-sysroot --check`, Pico setup and
  `build:pico-sketches --check`, `build:pico-board --check`, `build:fpga-pins --check`, Playwright.
- `compiler.yml` (when `tools/compiler/**` or `public/compiler/**` change, or by hand): rebuilds the
  WebAssembly compiler on x86-64 and compares with the committed files.
- `deploy.yml` (manual only; the repository is private): builds with `--base=/<repo>/` and deploys
  to GitHub Pages.

---

## 21. Development environment

- Dev container (`.devcontainer/`, `docs/devcontainer.md`, `scripts/devcontainer.sh`: `build`,
  `up`, `shell`, `claude`, `auto`, `yolo`, `codex`, `firewall`, `remove`): Node 22, Python 3.11
  with Ask's packages, headless Chromium for Playwright, Claude Code and OpenAI's Codex CLI
  (versions pinned in the Dockerfile; logins in Docker volumes; `codex login` relays the browser
  sign-in's `127.0.0.1:1455` callback into the container via `.devcontainer/codex-login.sh`),
  native build tools for the compiler build. The project folder is
  the only host folder mounted. Git commits and pushes are made on the host, not in the container.
- **Network**: a firewall allows Anthropic, OpenAI (for Codex), npm, GitHub and Sigstore only
  (`.devcontainer/allowed-domains.txt`). Other hosts (downloads.arduino.cc, ftp.gnu.org,
  storage.googleapis.com, datasheets.raspberrypi.com, pip-assets.raspberrypi.com,
  developer.arm.com, armkeil.blob.core.windows.net) are opened per run from the Mac with
  `./scripts/devcontainer.sh firewall "<hosts>"`, which replaces the previous extra list.
- `node_modules` is a Docker volume; `npm run dev` serves on port 5173, `npm run preview` on 4173.

---

## 22. Left out, limitations and ideas

### Deliberately left out (decided)

- **Ask** is paused (section 14); its links are hidden.
- **No in-browser compiling for the Pico**; its demos are precompiled. MicroPython was not added
  (it would need a build with compiler floating point, see below).
- **Pico boot ROM without floating point** (licence); programs from elsewhere that use the ROM's
  float routines stop with `rom-float`.
- **The Pico 2 (RP2350) and Pico W** are not supported (rp2040js emulates neither); the Raspberry
  Pi 5 can't be simulated in a browser.
- **FPGA view**: one device (HX1K TQ144), no constraints file and no board (iCEstick pins), no
  bitstream generation, no simulation of the configured FPGA.
- **Uno**: no 3D wires or external parts on the board (a 2D parts tray instead); no USB (the
  ATmega16U2's firmware isn't simulated; serial goes straight to the monitor).
- **Logic lab**: synthesisable modules only, no test benches; width mismatches and reg/wire misuse
  get no plain-English message (no citable source).
- **Compiler**: one `.ino` file, the four bundled libraries only, no warnings shown (same `-w` as
  the Arduino IDE), no LTO (`-Og -fno-lto`, so lines can be stepped).
- Tests run in Chromium only; no automated Safari/Firefox runs.
- Deployment is manual (private repository).

### Known limitations

- Simulation differences: `docs/simulation-differences.md` (Pico ROM start-up skipped, PIO on our
  clock, temperature fixed, slower than real time when busy, no USB/interrupt events, 3D model
  without small passives; Uno SPI pins don't move).
- The Pico's 3D part colours are ours (the STEP model has none); the RP2040 chip explorer has no
  QFN package drawing.
- The FPGA fabric view starts slightly off-centre (pan/zoom works).
- rp2040js bundles a Node-only `eval('require')` fallback; it never runs in a browser but the
  build prints a warning.
- nextpnr's GitHub repository (YoWASP) is archived while npm releases continue.
- Some content facts cite a schematic without a quote where the PDF text lacks it.
- Almost all content is `status: draft` (not yet reviewed by the owner).

### Ideas recorded for later

Ask improvements (section 14); Pico datasheets in Ask; Pico in-browser compiling (would need an Arm
GCC build like the AVR one) or MicroPython with compiler floating point; more RP2040 registers and a
QFN pinout drawing; an iCEstick constraints option and bitstream download; fitting the FPGA view;
3D wires and parts; Pico interrupt tracing (Events tab); more tours and lessons.

The Uno circuit workspace plan is approved in
[`circuit-workspace-plan.md`](circuit-workspace-plan.md), with source findings in
[`circuit-workspace-research.md`](circuit-workspace-research.md). Its first delivery is an isolated
[feasibility harness](circuit-phase1.md). Phase 2 adds the
[connection-plan editor and portable projects](circuit-phase2.md). Phase 3 adds the
[movable 3D assembly, virtual-footprint snapping and terminal-based wires](circuit-phase3.md).
Phase 4 adds [basic electrical behavior, GPIO/ADC coupling and fault diagnostics](circuit-phase4.md).
Phase 5 adds [grounded-emitter NPN switching and fault explanations](circuit-phase5.md).
Phase 6 adds [wired UART through the circuit](circuit-phase6.md). Phase 7 adds the
[learning workflow: guided lessons, accessibility, budgets](circuit-phase7.md), completing the
approved plan. After each
delivery, the agent stops for the owner to test and commit before continuing.

---

## 23. Open items for the owner

From `docs/HANDOFF.md`, still open:

- Review content and flip `status` to `checked`: part/pin cards (Uno and Pico), chip texts (both
  chips), tours, logic starters, messages, lessons.
- Confirm the ATmega328P datasheet link opens from the Mac.
- Safari (and Firefox) check and a VoiceOver pass per release.
- Run the Compiler workflow once on GitHub (x86-64 rebuild of the committed WebAssembly).
- The licences page links to the repository's `tools/compiler`; the repository must be public for
  the GPL source offer to hold.
- Tag `v1.0.0`, `v2.0.0`, `v3.0.0` (release notes in `docs/release-notes/`).

---

## 24. How to make common changes

Always: run `npm run check` and the relevant e2e specs, keep `check:content` passing, update this
file, and add a line to `CHANGELOG.md` for user-visible changes.

- **Edit a card or chip text**: change the Markdown/JSON, keep `[n]` markers and quotes exact;
  `npm run extract:datasheets` first if `tools/.cache/datasheets/` is empty, then
  `npm run check:content`.
- **Add a datasheet**: approval first; add it to `registry.json` (hash, pages, revision printed in
  the PDF, licence), host it in `public/datasheets/` only if redistributable, otherwise put the
  local copy in `tools/sources/datasheets/` and list it in its `SOURCE.md`.
- **Add a chip register**: add it to the chip JSON with every bit (reserved too), reset values,
  access, cited table page (first citation's quote must lead to the bit table for RP2040). Only
  trace registers whose reads have no side effects; add on/active rules to the chip's
  `TraceProfile` if a block's state depends on it.
- **Add an Uno demo**: `content/sketches/<id>/<id>.ino` + `meta.json`, `npm run build:sketches`,
  update tests that list demos. It will also compile in the browser if it uses only the bundled
  libraries.
- **Add a Pico demo**: `content/pico/sketches/<id>/<id>.c` (+ `.pio`) + `meta.json`,
  `npm run build:pico-sketches`. Use only features the simulator supports (see the differences
  file); floats are fine (compiler floating point).
- **Add a tour**: `content/lessons/<id>.json` with `board` and `sketch`; the checker validates
  targets; `tests/unit/tour-runs.test.ts` runs its actions; update the tour count in tests.
- **Add a logic starter or lesson**: `content/logic/starters/` (`.v` + `.json`) or
  `content/logic/lessons/<id>/`; lessons need a chip-side recorder in
  `app/lib/logic/lessons/chip.ts`.
- **Add a board**: geometry (`content/boards/<id>/board.json`, from CAD or a model), `parts.json`,
  part and pin cards, a chip model, a simulator implementing `SimBoard` with its worker, a
  `TraceProfile`, a `Lab` entry in `app/lib/lab.ts`, routes in `App.tsx`, the home page.
- **Add a dependency**: follow section 2; for anything that loads WebAssembly next to itself, add it
  to `optimizeDeps.exclude`; check the build doesn't ship unused assets (`du -sh dist`).
- **Change the compiler**: edit `tools/compiler/build.sh` or the sysroot script, rebuild, keep the
  byte-identical tests passing, run the Compiler workflow.
- **Change the lab layout**: `McuLabPage.tsx` decides what the right panel shows (`content`) and
  the shortcuts; styles are in the "Microcontroller lab" block at the end of `app/styles.css`
  (breakpoints 1100 px and 720 px, the run bar's container query at 960 px). The chip explorer
  still uses the older `.workbench` grid. Update `tests/unit/mcu-lab.test.tsx`,
  `tests/e2e/lab-layout.spec.ts` and `keyboard.spec.ts`.
- **Record a simulation difference**: add an entry to `docs/simulation-differences.md` (what, why,
  effect).
