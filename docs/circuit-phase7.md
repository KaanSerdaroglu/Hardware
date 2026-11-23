# Circuit workspace Phase 7: learning workflow

This delivery completes the approved circuit-workspace plan. It adds six guided circuit lessons
whose goals are checked against the live simulation, two more broken example circuits, an in-page
explanation of the simulator, accessibility coverage, a fresh-browser export round trip, and
transfer/throughput/resource budgets. Stop for the owner to test and commit. No dependency,
download, mesh or project-format change was added. Phone checks are omitted, as instructed in
Phase 5.

Decisions came from a short interview on 23 November 2026 (Phase 7 Q1–Q8, all accepted as
recommended): see [Decisions](#decisions). Details not covered there follow the Uno lab's tours.

## Try it visually

Run `npm run dev`.

1. Open **Tours**. A new section, **Circuit projects: wire it, break it, fix it**, lists six
   lessons. Click **An LED and its resistor**. The circuit page opens with a lesson panel above
   the 3D view: "step 1 of 4", a gold progress bar, cited text and model sources. The reversed LED
   is loaded; the goal "The simulation reports the LED as reverse biased" turns **Met** and the
   status reads "Goal met". Click **Next**.
2. Step 2: **Next** is disabled and the goal shows "Not yet … Now: 0.000 mA" with a hint. In
   **Wires**, Disconnect the two LED wires, then add Resistor · B → LED · Anode and LED · Cathode →
   Arduino Uno · GND. The goal turns Met at about 10 mA. Step 3: set the resistor to 680 Ω under
   **Edit component**; both goals turn Met (about 4.9 mA). Step 4: **Finish**. The panel closes, the
   **Lesson** chooser marks the lesson "(finished)", and the Tours page says "finished in this
   browser".
3. From the **Lesson** chooser, start **Serial over wires**. Fix the crossed TX/RX wires as the step
   says, click **Reset simulation** and **Run circuit**; the greeting reaches the terminal and the
   goal is met. **Back to this step** reloads the step's circuit; **Exit the lesson** closes the
   panel without changing your draft.
4. Start **Buttons need a pull resistor** and Run: execution stops at the floating D2 read. Add a
   10 kΩ resistor from Pushbutton 4 to a free GND pin; D2 reads 0 V. Run, press the button, the LED
   lights.
5. Open **How this simulator works** under the page title: what is modeled, what is not, and where
   the sources and differences are listed.
6. Export a project, open the app in a private window, import it: it reopens paused and runs the
   same way.

## Lessons

`content/circuit/lessons/<id>.json`, schema `app/schemas/circuitLesson.ts`, loaded and parsed by
`app/lib/circuit/lessons.ts`. All six are `draft` until the owner reviews them.

| #   | Lesson                       | Starting circuit(s)                     | What the learner does                                   |
| --- | ---------------------------- | --------------------------------------- | ------------------------------------------------------- |
| 1   | An LED and its resistor      | LED reversed                            | Read the reverse-bias notice, turn the LED round, 680 Ω |
| 2   | Voltage dividers and the ADC | Voltage divider, Potentiometer and ADC  | Read 2.5 V, run, turn the pot to 25% (ADC ≈ 768)        |
| 3   | Buttons need a pull resistor | Floating button input                   | See the floating-read stop, add a pull-down, press      |
| 4   | Brightness from PWM          | PWM LED                                 | Watch partial glow, see full-current pulses on PD6      |
| 5   | Switching with a transistor  | NPN weak base drive                     | See limited drive, change the base resistor to 2.2 kΩ   |
| 6   | Serial over wires            | UART TX/RX swapped, UART missing ground | Cross TX/RX, talk to the sketch, add the shared ground  |

A step can load an example circuit (replacing the draft, with undo, exactly like **Load example**),
select a component, and declare **checks**: current, voltage, finding active/absent, no errors,
running, NPN state, transcript text, ADC value, LED glow, a component parameter, or a pressed
button. Each check has learner text (`expect`) and a `hint`. Checks **latch** once met (a glow or a
press counts even after it ends). After a step loads a circuit, only snapshots of that circuit (a
later revision) count, so a previous circuit can never satisfy a new goal. **Next** unlocks when
every check is met; there is no skip, as in the Uno tours. Back, **Back to this step** (reloads the
step's circuit) and **Exit the lesson** are always available. The URL is
`#/circuits?lesson=<id>&step=<n>`.

Lesson checks are exercise expectations, shown only in the lesson panel as "Met / Not yet", the
current observed value and a hint. They never enter **Simulation diagnostics**, which keep reporting
only what the model detects (Q4).

Finished lessons are stored in this browser under `hardware-explorer:circuit-lessons-done`; they
are never exported. Storage failures are ignored (the mark lasts for the visit), as for tour
suggestions.

### Citations

Every step cites either registry datasheet pages (with verbatim quotes, validated as for tours) or
one or more electrical model profiles, whose page-cited sources are shown as **Model sources**.
The ATmega328P and Uno quotes reuse passages the existing content already cites, because this
container has no extracted datasheet text to verify new quotes against. The LED, NPN and passive
facts cite their model profiles, which link the Vishay/onsemi/Bourns/Omron pages. No PDF was
downloaded. `npm run check:content` validates for each lesson: the schema, file name = id,
citations and quotes, marker ranges and usage (steps with profiles may have paragraphs without
markers, because their sources are listed with the step), example names, and every component a
check or selection names against the circuit loaded at that step.

### New examples

- **LED reversed**: the Powered LED with anode and cathode swapped.
- **Floating button input**: the button joins D2 to 5 V with no pull-down. Its program is a seven-
  word generated AVR fixture embedded as portable HEX and source (`follow-d2.hex`: D13 follows D2,
  no pull-up), so no new sketch compilation was needed.

The Example dropdown now has 13 circuits.

## Accessibility and desktop operation

- `tests/e2e/a11y.spec.ts` now includes `/circuits`, a serial lesson with active notices and the
  floating-input lesson, in light and dark: WCAG 2.1 A/AA with axe (34 tests pass in total).
- A keyboard-only test completes the LED lesson from the Tours page: arrow keys in selects, Enter
  on buttons, typing the resistance. Step titles receive focus on each step.
- Lesson status ("2 goals still to meet", "Goal met") is a polite live region. Simulation
  diagnostics gained a polite, visually hidden summary: the number of active findings, whether the
  simulation stopped, and the newest finding's hint (a static text, so counters ticking in an
  observation do not re-announce).

## Budgets

| Budget                       | Value                                                                                                                                | Where                                |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------ |
| `/circuits` page transfer    | ≤ 350 KB (318 KB measured)                                                                                                           | `tests/e2e/budget.spec.ts`           |
| Worker throughput, 4× target | ≥ 0.15× real time for UART echo and PWM LED                                                                                          | `tests/e2e/budget.spec.ts`           |
| Long-run resources           | 3 s of busy echo: transcript ≤ 4,000 chars, trace ≤ 512, resolved history ≤ 100, UART queue < 64, snapshot < 64 KB, host time < 30 s | `tests/unit/circuit-budgets.test.ts` |

Measured throughput on the development container at a 4× target: UART echo 0.74×, NPN switch
0.67×, PWM LED 0.55× real time. The circuit **does not reach real time** there. The worker computes
for at most 10 ms per ~33 ms frame (Phase 4 scheduler), and Node runs the busy echo at about 0.75×
real time on one full core. The floor only catches gross regressions and is machine-dependent.
Raising the worker's time slice is a possible follow-up for the owner to decide.

## Fresh-browser round trip

`tests/e2e/circuit-lessons.spec.ts` exports **UART echo** (bundled program, hash-checked) and
**Floating button input** (embedded HEX), imports each into a new browser context with empty
storage, checks the stored project equals the exported file, that it restores paused, and that
running it behaves the same (greeting received; floating-read stop).

## Decisions

| #   | Accepted decision                                                                                |
| --- | ------------------------------------------------------------------------------------------------ |
| Q1  | Guided step panel with live checks, following the Uno tours.                                     |
| Q2  | Six lessons pairing working and broken states, from existing examples plus a generated fixture.  |
| Q3  | `content/circuit/lessons/*.json`, validated and cited, `draft`; Tours page and a Lesson chooser. |
| Q4  | Lesson checks shown only in the lesson panel (expected vs observed, hint), not in diagnostics.   |
| Q5  | Transfer budget, throughput smoke floor, long-run resource check.                                |
| Q6  | Axe on `/circuits` and lessons (light/dark), keyboard-only lesson, polite live announcements.    |
| Q7  | Collapsed "How this simulator works" section on the page, plus README and docs.                  |
| Q8  | Finished lessons remembered per browser, not exported.                                           |

## Files

- `app/schemas/circuitLesson.ts`, `app/lib/circuit/lessons.ts` (loading, `evaluateCheck`, finished
  marks), `app/components/circuit/CircuitLessonPanel.tsx`, `ProfileReferences.tsx` (shared with
  the simulation panel).
- `app/routes/CircuitProjectPage.tsx`: Lesson chooser, panel, "How this simulator works".
  `ToursPage.tsx`: circuit lessons section. `CircuitSimulation.tsx`: diagnostics announcement.
- `app/lib/circuit/electrical/examples.ts`: two new examples. `content/circuit/lessons/`: six files.
- `tools/lib/validate-content.ts`, `tools/check-content.ts`: lesson validation and count.
- Tests: `tests/unit/circuit-lessons.test.ts` (each lesson completed headlessly by scripted learner
  actions through the same `evaluateCheck`; goals not met before acting),
  `circuit-budgets.test.ts`, a new negative case in `validate-content.test.ts`,
  `tests/e2e/circuit-lessons.spec.ts`, and additions to `a11y.spec.ts` and `budget.spec.ts`.

## Verification

- Unit suite: 333 passed, one existing skip, including 8 lesson tests, 1 budget test and a new content-validation case.
- Browser: circuit suites, tours, keyboard, lessons and explorer simulation (43 passed); the full
  accessibility suite (34 passed); the new circuit budgets (3 passed). Phone tests excluded.
- Lint, TypeScript, content validation (6 circuit lessons), `check:circuit` (32 cases / 73
  checks) and the production build pass. The lesson panel screenshot was inspected.

## Limits

- Lessons are draft content and need the owner's review, like other draft content.
- Checks describe one intended solution path; a different correct fix that produces the same
  measured values also passes, but a check cannot judge intent beyond its declared values.
- Moving back to a step that loads a circuit reloads it (as tours reapply their actions).
- The README's original build-progress table predates this work and was not changed.
