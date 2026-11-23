# Circuit workspace phase 2: project and connections

Open **Circuit projects** in the header, or visit `http://localhost:5173/#/circuits` with
`npm run dev` running. The page edits a connection plan. It has no 3D assembly or Run control yet.
The existing Uno explorer is available through the link at the top.

## Visual walkthrough

1. **Create a connection.** Under Components choose **UART terminal** and **Add component**.
   Under Wires choose **Arduino Uno** as From component and **D1** as From terminal; choose
   **UART terminal 1** as To component and **RX** as To terminal. Read the preview and press
   **Add wire**. A named connection appears in the list. Use **Undo**, then **Redo**, and watch
   the wire count change. This is a saved connection only; UART execution comes in phase 6.
   The Uno names and fixed copper relationships are from the existing official board data;
   the editor links the [Arduino UNO Rev3 schematic, p. 1](../public/datasheets/arduino-uno-rev3-schematic.pdf#page=1).
2. **Insert leads and inspect contacts.** Add a **Resistor**. Under Breadboard insertions select
   **Resistor 1 / A** and **Virtual breadboard / A1**, then **Insert lead**. The contact map fills
   A1 and outlines A1–E1. Connected terminals lists those five holes and the resistor's A lead.
   Try inserting resistor B into A1 too: Diagnostics explains the occupied hole and suggests
   another hole or disconnecting the existing lead. The existing insertion stays intact.
   Choose **A2** instead and insert B. The two rows stay separate across the resistor.
3. **Move an assembly.** In Edit component select **Virtual breadboard**, change X/Z and rotation,
   and press **Save placement**. Select the inserted resistor: its displayed world coordinates
   move with the board, while its hole bindings stay the same. Its independent placement controls
   are disabled until both leads are unplugged. Coordinates are stored for phase 3; there is no
   moving 3D scene in this phase. Undo restores the entire placement edit.
4. **Save and reopen.** Rename the project, optionally choose a bundled program or upload a valid
   Uno HEX file. Confirm **Saved in this browser**, then refresh: components, parameters,
   placement, wires, insertions and program return. Export the project, choose **New project**,
   then import the exported JSON: the complete project returns. New/import are undoable within
   the current page session. Projects reopen stopped; undo history does not survive a reload.
5. **Check visible failures.** Import a text file containing `{broken` (rename it `.json`). The
   error and recovery hint remain in Diagnostics; the current circuit and saved copy remain.
   To exercise conflicting saves, open the page in two tabs; make and save an edit in the first,
   then edit the second. The second tab blocks autosave instead of knowingly overwriting the
   first. Export the draft and/or existing saved copy before explicitly replacing the saved copy.
6. **Check a small screen.** Narrow the browser to a phone width. The editor becomes one column;
   all actions remain available. The header navigation scrolls horizontally when needed.

## What this phase establishes

Versioned portable project data, stable terminal IDs, fixed-contact net compilation, explicit
junctions and hole occupancy, parent-relative placement, separate electrical/layout revisions,
50-edit undo/redo, autosave with visible recovery, strict import/export and saved programs.

The virtual breadboard layout is labeled as software-defined, not a downloaded manufacturer
model. A connection can still be electrically wrong: the solver and electrical fault diagnostics
are later phases. Mechanical fit is also deferred. Stored program settings do not imply that
execution or a particular UART mode is implemented.

The owner tests and makes commits. **Stop after phase 2; wait for authorization before phase 3.**

## Validation

- Full unit suite: 255 passed, 1 pre-existing skip; 24 tests cover the new project model/session.
- Five new Chromium scenarios plus the existing navigation smoke test pass, including mobile
  accessibility in light and dark mode. Desktop and phone screenshots were also inspected locally.
- TypeScript, ESLint, content validation and changed-code formatting checks pass. Production
  build passes with the existing upstream WebAssembly/chunk-size and rp2040js warnings.
- No new dependencies or asset downloads. No external web requests or commits.
