# Circuit workspace phase 3: 3D assembly

Open **Circuit projects** (`#/circuits`). The existing connection editor now has a 3D assembly
view with Explore, Arrange and Wire modes. Electrical simulation and UART communication remain
later phases; the view never implies that a saved circuit has been electrically validated.

## Visual verification

1. **View the whole assembly.** Try **Fit circuit**, **Top view**, **Underside view**, and dragging
   empty space to orbit. Select an object with **Selected object**, then **Focus selected**.
   The underside stays visible because there is no opaque floor below the models.
2. **Move and cancel.** Choose **Arrange**, drag the Uno or breadboard, and inspect the preview.
   Nothing is saved until **Apply placement**. Press Escape or **Cancel preview** to restore the
   original position. Apply a move, then try Undo/Redo. **Rotate +90°** is also undoable. Precise
   X/Z/rotation fields remain under Components for keyboard users.
3. **Fit a component.** Under Components add a resistor, return to Arrange, leave its anchor at
   **A**, choose **A1** under Snap hole and press **Preview insertion**. The resistor's leads bind
   to A1 and A5; inspect the preview and apply. You can also drag a loose component over the
   breadboard with snapping enabled. Every lead must fit an available hole before applying.
   For a pushbutton, choose anchor **1**, hole **E5**, orientation **0°** to straddle the gap.
4. **Exercise placement errors.** Preview the resistor at A29: its other lead would fall off the
   board, so the operation is rejected with a correction hint. Attempt another component in an
   occupied hole: the existing circuit stays intact. Old Phase 2 bindings remain readable and
   get a placement warning if their leads do not align; gold dashed lines identify those logical
   bindings. Select the part and preview a valid insertion to correct them.
5. **Move an assembly.** After inserting a resistor, select and move/rotate its breadboard. The
   resistor follows, its insertion IDs and hole bindings stay unchanged, and connected wire ends
   follow the terminals. Moving the inserted part independently is blocked with an explanation;
   unplug its leads first, or explicitly preview a new insertion to rebind it.
6. **Wire the Uno.** Add a UART terminal, choose Wire mode, and use Fit circuit or Focus selected
   to make its terminals easy to see. Click Uno D1, then the virtual UART's RX terminal. Review
   the named endpoints and press **Connect terminals**. The existing named From/To controls are
   the keyboard alternative. This saves a wire; it does not transmit serial data yet.
7. **Reshape and reopen.** Choose a wire under **Wire routing**, add an X/Z bend point, change its
   color, and move the Uno. Endpoints follow the components; bend points stay in world space.
   Try Disconnect/Undo, refresh, and export/import. The same component poses, connections, bends
   and colors return. Wire crossings never create connections.

## Implementation and provenance

- `app/lib/circuit/geometry.ts` defines component-local terminal coordinates, parent-relative
  transforms, wire paths, fitting bounds and atomic whole-component insertion. `session.ts`
  accepts previews only at their original revision and preserves existing undo/save semantics.
- `app/components/circuit/` contains the lazy Three.js scene, generated component geometry,
  accessible controls, preview workflow and visible graphics-error fallback. All 400 breadboard
  contacts share one instanced mesh per board. The existing Uno PCB and package renderer is reused;
  the board explorer itself is unchanged. A floor grid is visible only from above.
- Geometry and physical pin ordering are distinct from the electrical model. The added shapes are
  generated illustrations with explicit named terminal positions, **not manufacturer 3D assets**.
  `app/lib/circuit/modelSources.ts` supplies the in-app provenance notes and source-page links.
  No manufacturer branding or geometry files are redistributed.
- The software-defined breadboard v1 is 50 × 84 × 8 mm with 2.54 mm pitch, a 7.62 mm E–F gap,
  30 split rows and four separate 25-hole rails. Its Phase 2 contact groups are unchanged. It is
  not a BB400 manufacturing model. Lead footprints are deliberate software definitions, with
  formed leads: resistor 10.16 mm, diode 7.62 mm, LED 2.54 mm, NPN 2.54 mm, button 7.62 × 5.08 mm,
  and a triangular pot footprint. Mechanical checks enforce these footprints, not every real
  variant's dimensions or manufacturing tolerances.

Mechanical references reviewed online on 23 Nov 2026:

| Generated outline | Official reference                                                                                          | Used here                                                                                |
| ----------------- | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Resistor          | [Vishay MRS16/MRS25, p. 2, 07-Mar-2016](https://www.vishay.com/docs/28724/mrs16m25.pdf#page=2)              | MRS25 body envelope; formed leads are our choice.                                        |
| LED               | [Vishay TLDR5800, p. 4, 16-Mar-2015](https://www.vishay.com/docs/83004/tldr5800.pdf#page=4)                 | 5 mm outline and 2.54 mm lead pitch. Colors remain visual settings.                      |
| Diode             | [Vishay 1N4148, p. 3, 07-Nov-2024](https://www.vishay.com/docs/81857/1n4148.pdf#page=3)                     | DO-35 body envelope and cathode band.                                                    |
| NPN               | [onsemi 2N3904, pp. 1, 7–8, Oct-2024 rev. 3](https://www.onsemi.com/pdf/datasheet/2n3904-d.pdf#page=1)      | TO-92 outline; reference pin names E/B/C. Not a universal transistor pinout.             |
| Pushbutton        | [Omron B3F, p. 7](https://components.omron.com/us-en/system/files/2023-01/datasheet_pdf/A070-E1.pdf#page=7) | 6 mm tactile body; our formed footprint and existing logical contact names are retained. |
| Potentiometer     | [Bourns 3386, p. 2](https://www.bourns.com/docs/product-datasheets/3386.pdf#page=2)                         | Square trimmer outline and named wiper; not a manufacturer-specific suffix footprint.    |

The direct Omron PDF fetch redirected to an inaccessible host; the official indexed drawing text
was available. A direct Vishay diode fetch timed out; its official indexed package drawing was
available. No source PDFs or model archives were saved locally, so file-level source hashes and
redistribution review remain prerequisites for any future manufacturer-specific asset release.
No new dependency or external asset was downloaded into the project.

## Deliberate limits

Body collisions, wire tension and lead-flex physics are not modeled. Snapping validates terminal
alignment, hole availability and project constraints; it does not certify that a real part fits a
real breadboard. Legacy individual insertion controls remain available and cannot silently disguise
misaligned placements. Model provenance, limitations and placement problems remain visible.
Wire bends are edited through coordinate controls; endpoints remain attached after rotation.
Undo/redo and save/export include committed edits only, never in-progress drag previews.

## Validation

- Full unit suite: 265 passed, one pre-existing skip, including ten new geometry/snap tests.
- Six new Chromium assembly scenarios pass: terminal picking, routing, preview/cancel/apply,
  assembly movement, rotation, underside view, automatic snapping, rejected placements and WebGL
  fallback. Five existing circuit-project scenarios also pass, including mobile accessibility
  in light and dark mode.
- All four existing Uno/Pico underside-view checks pass; the home page stays within its 250 KB
  loading budget. Sixteen targeted browser checks passed across the two runs.
- TypeScript, production build, ESLint, content validation, changed-code formatting and whitespace
  checks pass. Build output retains the existing dependency/chunk-size warnings.
- Assembled desktop, focused breadboard, underside and phone screenshots were inspected locally.

**Stop after this phase.** The owner tests and commits before authorizing basic electrical behavior
in phase 4.
