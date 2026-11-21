# Handoff: where the project stands

Written at the end of the claude.ai session that built phases 0 and 1
(https://claude.ai/code/session_01UwUXjPHHy8SrWdLonXCn87, 21 Nov 2026), so a Claude Code session
in the dev container can continue without that conversation.

## The plan

Full brief: https://claude.ai/artifact/CHmqcPbhHWEkQkzE4vbg9j. Twelve phases in three releases;
each ends with tests passing, then **stop and report**.

| Phase | What                                                                        | Status                                   |
| ----- | --------------------------------------------------------------------------- | ---------------------------------------- |
| 0     | Setup: repo, CI, schemas, content checker                                   | Done                                     |
| 1     | Board explorer: 3D Uno, clickable parts **and individual header pins**      | Done                                     |
| 2     | Datasheet library and written part cards (+ pin cards), PDF viewer          | **Done, awaiting owner review**          |
| 3     | Ask (RAG over the project's datasheets; core feature, not optional)         | Code done; models and evaluation pending |
| 4     | Chip explorer: ATmega328P blocks, registers, bits                           | Planned                                  |
| 5     | Simulation: avr8js in a worker, precompiled demos                           | Planned                                  |
| 6     | Live tracer: blocks light up as code runs                                   | Planned                                  |
| 7     | Guided tours, release 1                                                     | Planned                                  |
| 8–9   | Logic lab (Yosys/DigitalJS/Surfer), build-the-peripheral lessons, release 2 | Planned                                  |
| 10–11 | In-browser compiling (avr-gcc-wasm), Pico + FPGA view, release 3            | Planned                                  |

Phase details ("Build" and "Done when") are in the brief's **Build plan** section.

## Decisions already made

- **3D:** Three.js via React Three Fiber + drei. The board is generated from Arduino's Eagle CAD
  file by `tools/build-board.ts` (no KiCad). Each component is drawn from its package type.
- **Sketches:** precompiled demo library first (arduino-cli in CI); in-browser compiling in phase 10.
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
