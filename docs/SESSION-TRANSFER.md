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

| Phase | What                                                                        | Status                                   |
| ----- | --------------------------------------------------------------------------- | ---------------------------------------- |
| 0     | Setup: repo, CI, schemas, content checker                                   | Done                                     |
| 1     | Board explorer: 3D Uno, clickable parts and individual header pins          | Done                                     |
| 2     | Datasheet library, part cards and pin cards, PDF viewer                     | Done and verified; owner review          |
| 3     | Ask (RAG over the project's datasheets; core feature, not optional)         | Code done; models and evaluation pending |
| 4     | Chip explorer: ATmega328P blocks, registers, bits                           | Planned                                  |
| 5     | Simulation: avr8js in a worker, precompiled demos                           | Planned                                  |
| 6     | Live tracer: blocks light up as code runs                                   | Planned                                  |
| 7     | Guided tours, release 1                                                     | Planned                                  |
| 8–9   | Logic lab (Yosys/DigitalJS/Surfer), build-the-peripheral lessons, release 2 | Planned                                  |
| 10–11 | In-browser compiling (avr-gcc-wasm), Pico + FPGA view, release 3            | Planned                                  |

## Decisions already made

- **3D board** is generated from Arduino's Eagle CAD files by `tools/build-board.ts` (no KiCad).
  Each component is drawn from its package type. The Arduino name, logo and credits are left off
  the 3D silkscreen (trademark).
- **Sketches:** a precompiled demo library first (arduino-cli in CI); in-browser compiling only in
  phase 10.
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

## Phase 3 (Ask): state on 21 Nov 2026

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
