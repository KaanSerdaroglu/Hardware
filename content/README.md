# Content

All teaching content lives here as plain files, so it can be reviewed like code.
`npm run check:content` validates everything against the schemas in `app/schemas/`
and fails if any claim lacks a citation or cites a page that does not exist.

| Folder | What it holds | Format |
| --- | --- | --- |
| `boards/<id>/board.json` | Board geometry generated from CAD files (`npm run build:board`); do not edit by hand | JSON, `BoardGeometrySchema` |
| `boards/<id>/parts.json` | How the board's parts are named and grouped; one group becomes one part card | JSON, `BoardPartsSchema` |
| `datasheets/registry.json` | Every datasheet the project uses, its URL, page count and licence | JSON, `DatasheetRegistrySchema` |
| `parts/<board>/<id>.md` | One card per part group (what it is, why it is there); the id matches a group in `parts.json` | Markdown with YAML front matter, `PartCardMetaSchema` |
| `pins/<board>/<id>.md` | One card per header signal; `pins` lists the header pins it explains (`"IOH.6"`), and every header pin has exactly one card | Markdown with YAML front matter, `PinCardMetaSchema` |
| `chips/<id>.json` | A chip's internal blocks, registers, bits and pins | JSON, `ChipModelSchema` |
| `sketches/<id>/` | A demo sketch: `<id>.ino` (source) and `meta.json` (title, summary, parts, citations) | `SketchMetaSchema` |
| `sketches/manifest.json` | Written by `npm run build:sketches`: hashes of each built `.hex` and its source, tool versions | `SketchManifestSchema` |
| `lessons/<id>.json` | Guided tours: steps with cited text and actions (where to look, what the chip runs) | JSON, `TourSchema` |
| `code-sources.json` | Source text that can be cited by file and lines (Arduino's AVR core 1.8.8, the Yosys manual 0.70) | JSON, `CodeSourceSchema` |
| `logic/starters/<id>.json` + `<id>.v` | Logic-lab starter modules: the Verilog, and its cited explanation, "Try this" and related chip blocks | JSON, `LogicStarterSchema` |
| `logic/lessons/<id>/` | A build-the-peripheral lesson: `lesson.json` (steps, hints, the block and demo it is compared with), `skeleton.v`, `solution.v` | JSON, `LogicLessonSchema` |
| `logic/messages.json` | Plain-English explanations of common Verilog mistakes, one per id the lab can show | JSON, `LogicMessagesSchema` |

Rules:

- File names match the `id` inside the file.
- Every part card, pin card, block and register cites at least one datasheet page.
- Card text is plain paragraphs separated by blank lines. Every paragraph ends with markers such
  as `[1]` or `[1, 3]`, numbered in the order of the card's `citations`, and every citation is
  used at least once.
- A citation's `page` is the PDF page number (as a PDF viewer counts), not the printed label.
  `quote` is a short verbatim excerpt from that page; the viewer marks it in the PDF. After
  `npm run extract:datasheets`, `npm run check:content` also checks that each quote is really on
  its page.
- Facts about the board cite Arduino's schematic or pinout; facts about a chip cite its datasheet.
- `status: draft` until the text has been checked against the cited pages; then `checked`.
- Files starting with `_` are ignored (use them for notes and templates).

Chip models (`chips/<id>.json`):

- A part card links to its chip with `chip: <id>`. The chip's pins must agree with the pin names
  in the board's CAD file; the checker compares them, and the chip explorer traces each pin to
  the headers through the board's copper.
- A block's `body` follows the card text rules above (paragraphs ending in `[n]` markers).
  `layout` places it on the diagram's 12-column grid; blocks must not overlap.
- A register lists every bit exactly once. A field is one bit (`"bit": 3, "name": "WGM02"`), a
  run of bits holding one number (`"bit": 0, "width": 8, "name": "TCNT0[7:0]"`), or reserved
  (`"reserved": true`, no name). 16-bit pairs such as TCNT1H/TCNT1L are one register of
  `"size": 16` at the low byte's address.
- A register's first citation is its description page, quoting the heading
  (`"TCCR0A – Timer/Counter Control Register A"`). With the datasheet text extracted, the checker
  also compares each 8-bit register's bit names, access and reset values with the bit table
  printed on that page.
- Every field has a `reset` value, one character per bit from high to low: `0`, `1`, `x`
  (undefined, "N/A" in the datasheet) or `?` (depends on something else; the description says
  what).
- A field that selects among options can carry `settings` tables (bits from high to low, one row
  per value, and a citation of the datasheet table). Put the table under the highest bit, and
  let the other bits point to it.
- Two reading levels: `body`/`description` are Basics, `inDepth` is In depth. A block's In depth
  text has its own citations and follows the card text rules; a register's In depth description
  may add citations to the register's own.
- Each block has a `status` (`draft` or `checked`) covering both levels and its registers.

Demo sketches (`sketches/<id>/`):

- After editing a `.ino`, run `npm run build:sketches` (needs `npm run setup:arduino` once). It
  writes `public/sketches/<id>.hex` and the manifest; `check:content` fails while a source and its
  `.hex` disagree, and CI rebuilds every sketch to check the committed `.hex` files.
- `parts` lists the external parts shown in the parts tray, with the Uno pin each is wired to.
- `watch` lists the board pins the logic analyser starts with (up to 8), e.g. `["D13"]`.

Code citations:

- A claim about what Arduino's own functions do (pinMode(), analogWrite(), Serial) cites the core's
  source: `{ "source": "arduino-avr-core", "file": "cores/arduino/wiring_digital.c", "lines": [29, 59],
  "quote": "*reg |= bit;" }`. The app links it to that file and those lines on GitHub at the pinned
  tag. With the toolchain installed (`npm run setup:arduino`), the checker verifies that the lines
  exist and contain the quote.

Tours (`lessons/<id>.json`):

- Each step has a title, a body following the card text rules, its own `citations`, and `actions`
  applied in order when it opens: `board` / `chip` (where to look), `load` (the tour's sketch),
  `run-to-line`, `run-until` (an interrupt), `run-for`, `run`, `pause`, `tab` (and analyser pins).
  A `wait` makes Next wait for the learner: `press` a button, `turn` a knob, or `send` a line.
- The checker requires every `run-to-line` to be a line the sketch can stop on (from its line map),
  and every part, pin, block, register and event to exist; a unit test plays every tour's run actions
  on the real demos.
- `related` lists the part groups and blocks whose cards offer "Take the tour".

Logic lab (`logic/`):

- A starter's `body` follows the card text rules and cites the Yosys manual (`"source":
  "yosys-manual"`, file under `docs/source/`, lines, quote) or a datasheet page. `tryThis` is an
  instruction and cites nothing. `` `code` `` in text is set in the mono face.
- `related.blocks` names chip blocks by chip, id and the block's own `name` (checked against the
  chip model), so the lab can link to them without loading the chip.
- `messages.json` must hold exactly the ids in `MESSAGE_IDS` (`app/lib/logic/diagnose.ts`).
- Every starter's behaviour is checked by `tests/unit/logic-starters.test.ts` with the real Yosys.
- Lessons: each step's `body` follows the card text rules; `hints` are instructions and cite
  nothing. The ports in `skeleton.v` must stay as `LESSON_PORTS` in
  `app/lib/logic/lessons/compare.ts` lists them. `tests/unit/logic-lessons.test.ts` requires the
  solution to match the real block and the skeleton not to.
