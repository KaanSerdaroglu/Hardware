# Repository Guidelines

## Project Structure & Module Organization

Hardware Explorer is a browser-only React/TypeScript application built with Vite.

- `app/routes/` contains pages; `app/components/` contains UI; `app/lib/` contains simulation, compiler, and other logic.
- `app/schemas/` defines Zod schemas for teaching material in `content/`.
- `public/` holds static models, datasheets, sketches, and WebAssembly assets.
- `tools/` contains offline asset pipelines; `tests/` contains unit tests, browser tests, and fixtures.
- Read `docs/PROJECT.md` for architecture and `docs/HANDOFF.md` for decisions.

## Build, Test, and Development Commands

Use Node.js 22 or newer. After download approval, install dependencies with `npm ci`.

- `npm run dev`: start Vite at `http://localhost:5173`.
- `npm run build`: type-check and build into `dist/`.
- `npm run preview`: serve the production build locally.
- `npm run check`: run ESLint, TypeScript, unit tests, and content validation.
- `npm run format:check`: verify Prettier formatting; `npm run format` applies it.
- `npm run test:e2e`: run Playwright; its configuration builds and serves the app on port 4173.

## Coding Style & Naming Conventions

Use two-space indentation, LF endings, and a final newline. Prettier specifies single quotes, trailing commas, and a 100-character print width. TypeScript uses strict checking; follow ESLint's React Hooks rules. Use PascalCase for component files (`BoardViewport.tsx`), camelCase for helpers, and descriptive content identifiers such as `pico-blink-to-pio`.

## Testing Guidelines

Place Vitest tests in `tests/unit/**/*.test.ts` or `.test.tsx`; they use jsdom and `tests/setup.ts`. Run `npm test` or `npm run test:watch`. Place Chromium Playwright scenarios in `tests/e2e/*.spec.ts`; browser installation requires download approval. Add regression coverage for changed behavior; no numeric coverage threshold is configured. Run content validation for teaching-material changes and relevant pipeline `--check` commands for generated assets.

## Commit & Pull Request Guidelines

History uses short descriptive subjects such as `Add openai to container` and phase labels such as `Phase 10: Compiler and user code`; no Conventional Commits requirement is evident. For PRs, describe behavior changes, link relevant issues, list validation, and include screenshots for UI changes. Keep `docs/PROJECT.md` current and document simulation differences in `docs/simulation-differences.md`.

## Agent & Content Rules

Follow `CLAUDE.md`: agents must not commit or push. Never install agent skills without the owner's approval; scan them first with `scripts/check-skills.sh` and read each `SKILL.md`. Never change `.git/hooks`, `.git/config` or `core.hooksPath`, and name any change to files that run on the owner's Mac (see `docs/devcontainer.md`, "Skills and commits"). Obtain approval before downloads; use official sources and review new dependencies. Learner-facing explanations require source-page citations; board facts cite official schematics or pinouts. Preserve the established quiet visual design.
