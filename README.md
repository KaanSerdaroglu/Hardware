# Hardware Explorer

Learn how hardware works on the inside. Click any part of a real Arduino Uno, open its
ATmega328P chip, and watch the blocks inside work while real code runs. A second lab turns
Verilog into gates you can see and simulate. **Circuit projects** let you wire LEDs, buttons,
potentiometers, a transistor and a virtual serial terminal to a 3D Uno, run real programs through
the circuit, and follow guided lessons that check your fixes against the live simulation.
Everything runs in the browser.

Project brief: <https://claude.ai/artifact/CHmqcPbhHWEkQkzE4vbg9j>

## Getting started

Requires Node.js 22 or newer.

```sh
npm install
npm run dev          # start the dev server at http://localhost:5173
```

| Command                           | What it does                                                                 |
| --------------------------------- | ---------------------------------------------------------------------------- |
| `npm run dev`                     | Development server with hot reload                                           |
| `npm run build`                   | Type-check and build the static site into `dist/`                            |
| `npm run preview`                 | Serve the built site locally                                                 |
| `npm test`                        | Unit tests (Vitest)                                                          |
| `npm run test:e2e`                | Browser tests (Playwright); run `npx playwright install chromium` once first |
| `npm run lint` / `npm run format` | ESLint / Prettier                                                            |
| `npm run check:content`           | Validate everything in `content/`                                            |
| `npm run extract:datasheets`      | Extract datasheet page text into `tools/.cache/` (enables quote checks)      |
| `npm run ask:evaluate`            | Ask: compare the downloaded search models (Python; see `docs/ask.md`)        |
| `npm run ask:build`               | Ask: write the search index to `public/ask/`                                 |
| `npm run check`                   | Lint, type-check, unit tests and content check together                      |

## Working with Claude Code in a container

`.devcontainer/` and `scripts/devcontainer.sh` run Claude Code in an isolated Docker container
that sees only this folder, with outbound network limited to Anthropic, npm and GitHub. See
[docs/devcontainer.md](docs/devcontainer.md). Project rules for Claude are in `CLAUDE.md`, and the
current state of the work is in [docs/HANDOFF.md](docs/HANDOFF.md).
What the project supports, how each part works and what was left out: [docs/PROJECT.md](docs/PROJECT.md).

## Project layout

```
app/          React app (TypeScript)
  schemas/    Zod schemas for all content (shared with tools/)
  routes/     One component per page
  components/ Shared UI
  lib/        Small helpers
content/      Teaching content: boards, datasheet registry, part cards, chip models, lessons
tools/        Node scripts for content checks and offline asset pipelines
  sources/    Third-party source files (Arduino's CAD files) the pipelines read
tests/        unit/ (Vitest), e2e/ (Playwright), fixtures/
public/       Static files copied as-is into the build
```

## Deploying

Pushing to `main` runs `.github/workflows/deploy.yml`, which builds the site and publishes
it to GitHub Pages. In the repository settings, set **Pages → Source** to **GitHub Actions**.

## Build progress

| Phase                         | Status  |
| ----------------------------- | ------- |
| 0 · Setup                     | Done    |
| 1 · Board explorer            | Next    |
| 2 · Datasheets and part cards | Planned |
| 3 · Ask (RAG)                 | Planned |
| 4 · Chip explorer             | Planned |
| 5 · Simulation                | Planned |
| 6 · Live tracer               | Planned |
| 7 · Guided tours, release 1   | Planned |
| 8–9 · Logic lab, release 2    | Planned |
| 10–11 · Extensions, release 3 | Planned |

## Circuit projects

`#/circuits` (navigation: **Circuit projects**) is a bounded, quasi-static circuit simulator around
the Uno, delivered in seven phases: see `docs/circuit-workspace-plan.md` and `docs/circuit-phase1.md`
… `docs/circuit-phase7.md`. Six guided lessons live in `content/circuit/lessons/` and are listed on
the Tours page. What the models leave out is in `docs/simulation-differences.md`.

## How the 3D board is made

The Arduino Uno model is generated from Arduino's own Eagle CAD file
(`tools/sources/arduino-uno-rev3e/`), so every part sits exactly where it is on the real
board and is named by its reference designator (U3, Y1 and so on).
`tools/build-board.ts` turns the CAD file into `content/boards/arduino-uno/board.json`
(outline, pads, traces, silkscreen and part positions), and the app draws each component
from its package type in Three.js. Part names and grouping live in
`content/boards/arduino-uno/parts.json`.

## Licence

Code: MIT (`LICENSE`). Content in `content/`: CC BY-SA 4.0 (`content/LICENSE.md`).
Third-party datasheets stay under their owners' terms.
