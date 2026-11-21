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
| `chips/<id>.json` | A chip's internal blocks, registers, bits and pins | JSON, `ChipModelSchema` |
| `lessons/<id>.json` | Guided tours | JSON, `TourSchema` |

Rules:

- File names match the `id` inside the file.
- Every part card, block and register cites at least one datasheet page.
- `status: draft` until the text has been checked against the cited pages; then `checked`.
- Files starting with `_` are ignored (use them for notes and templates).
