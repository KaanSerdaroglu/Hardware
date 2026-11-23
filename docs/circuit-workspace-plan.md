# Circuit workspace: implementation plan

Status: approved by the owner on 23 November 2026 after Q1–Q16. Implementation is authorized
one delivery phase at a time. After each phase, stop, briefly explain the changes and visual
testing steps, and wait for the owner to test and make commits. Never commit or push.
Phase 1 supplies the isolated [feasibility harness and report](circuit-phase1.md). The owner then
authorized phase 2, delivered as the [project and connections editor](circuit-phase2.md), followed
by phase 3, the [3D assembly](circuit-phase3.md), and phase 4,
[basic electrical behavior](circuit-phase4.md), and phase 5,
[NPN switching](circuit-phase5.md), phase 6, [wired UART](circuit-phase6.md), and phase 7, the
[learning workflow](circuit-phase7.md). Phase 7 is delivered for owner testing; it completes this
plan. Later scope (section 7) needs a new request. Current continuation context: [SESSION-TRANSFER.md](SESSION-TRANSFER.md).
Evidence: [research note](circuit-workspace-research.md).

## Agreed outcome

Build an Arduino Uno circuit workspace in the existing browser-only application. Learners
place and connect components, run their compiled programs, inspect voltages/current and digital
signals, and receive explanations and corrective hints for every detected problem.

This is a supported component library with documented approximations, not a promise to simulate
arbitrary electronics or detect every possible mistake. A model limitation, numerical failure,
or unsupported configuration must be visible; it must never masquerade as a working circuit.

### Decisions from the interview

| Question | Accepted decision                                                                                                                                                                |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q1       | Basic voltage/current behavior and transistor switching first; amplification later.                                                                                              |
| Q2       | One microcontroller plus peripherals first; communicating programmable boards later.                                                                                             |
| Q3       | Free wiring from a curated library, plus guided examples.                                                                                                                        |
| Q4       | Objects move on a flat surface and rotate vertically; camera can orbit underneath.                                                                                               |
| Q5       | Explore, Arrange, and Wire modes. Empty-space drag controls the camera.                                                                                                          |
| Q6       | Wires follow terminals and allow bend points; no tension/collision physics or accidental unplugging.                                                                             |
| Q7       | Arduino Uno first; design extension points for Pico.                                                                                                                             |
| Q8       | Solderless breadboard, including its real internal connectivity and hole occupancy.                                                                                              |
| Q9       | Electrical connection changes pause execution. Layout changes do not. Buttons/pots operate live.                                                                                 |
| Q10      | Browser autosave and project export/import; restore stopped, not a processor-state snapshot.                                                                                     |
| Q11      | Wires, resistors, LEDs, pushbuttons, potentiometers, diodes, NPN switching transistor, breadboard and Uno.                                                                       |
| Q12      | A clearly identified virtual UART terminal is the first communication peripheral. SPI/I²C follow later.                                                                          |
| Q13      | Incorrect circuits are allowed to be assembled. Faults have explanations and correction hints; severe faults stop/prevent execution. No simulated destruction/heating initially. |
| Q14      | Inspect connection voltage relative to circuit ground and component current with a stated direction; retain digital logic analyser.                                              |
| Q15      | Treat the Uno as already powered; model external supply pins and GPIO limits, not its internal USB/regulator/power-selection circuit.                                            |
| Q16      | In the circuit workspace, the Serial monitor uses the wired UART terminal and cannot bypass the circuit. The existing explorer retains its direct monitor.                       |

The owner's additional requirement overrides a minimal warning scheme: **all detected problems,
large or small, must be reported with what appears wrong and hints for correction.**

### Power and serial behavior

- Q15 accepted: the Uno is already powered; model supply pins, GPIO behavior and electrical
  limits, without solving the internal USB/regulator/power-selection circuit. External power and
  ground connections still matter. Document the simplification.
- Q16 accepted: in the circuit workspace the Serial monitor belongs to the wired UART
  terminal; it must not bypass missing/wrong wiring. The existing explorer retains its direct
  monitor. This requires explicit serial ownership, not two receivers attached to USART0.

There are no outstanding product-scope questions from this interview. Solver choice, specific
component variants/assets, numerical tolerances, UART capabilities and performance limits remain
explicit engineering investigations in the first phase. A finding that changes the agreed scope
must be brought back to the owner rather than silently narrowing the feature.

## 1. Assets and terminal definitions

Keep three independent descriptions per component: visual geometry, physical terminal locations,
and electrical behavior. A mesh or STEP file is not an electrical simulation model.

- Reuse the existing official-source Uno geometry and header identifiers. The board moves as one
  assembly; its soldered components are inspected, not independently rearranged.
- Generate simple wires and component package shapes procedurally where practical. Verify package
  dimensions and pin order against the chosen manufacturer's revisioned documents. Label these
  as generated representations, not manufacturer-supplied models.
- Prefer manufacturer geometry when appropriate and its redistribution terms have been checked.
  Do not assume that a public download or an official product page clears redistribution.
- For each supported part, record manufacturer/part variant, dimensions, pinout, behavior model,
  parameters, supported operating range, source pages, source revision/hash and asset provenance.
  Transistor pin order must follow the selected variant rather than a generic TO-92 assumption.
- Use a documented breadboard layout; define every tie strip and any rail break explicitly.
  Highlight the connected holes while inserting a lead. A hole cannot silently accept overlapping
  leads. Unsupported mechanical placement produces an explanation.
- Treat the UART terminal as an explicitly virtual instrument with its own purpose-built visual.
  Its operating levels, grounding and protocol capabilities need a published in-app specification.

Before any package, datasheet, CAD or model download: list each item and official source and obtain
the approval required by CLAUDE.md. Before every web request: announce its purpose to the owner.
No asset or package downloads have been approved by this plan.

## 2. Project model and workspace

A versioned project stores instances with stable IDs, component-definition versions, parameter
values, terminal connections, breadboard insertion bindings, layout transforms, wire bend points
and the program. Endpoint identity must not depend on mesh triangle numbers or screen coordinates.

Model a wire as two terminal references plus a visual route. Compile connections and breadboard
tie strips into electrical nets. Visual crossings never create a junction. Moving an inserted
component changes its hole bindings only through an explicit electrical edit; moving a breadboard
assembly carries its inserted components. Show a placement preview and make the whole edit undoable.

Separate layout revisions from electrical revisions. Wire reshaping and board movement update
only layout; net/terminal/value-model changes update the electrical revision. Components retain
their identities through movement. Relative transforms keep wire ends attached after rotation.

Proposed UI:

- Explore: current inspection, measurements and diagnostic highlights.
- Arrange: place/move/rotate objects, with insertion snapping and occupied-hole feedback.
- Wire: choose named terminals, preview the connection, then commit it; support explicit junctions.
- Fit the entire circuit or focus a selected object; preserve underside orbit and reduced motion.
- Provide a keyboard-accessible component/terminal list and equivalent connection controls.
- Offer undo/redo, explicit disconnect/delete, and protection against accidental camera gestures.

Autosave must report storage failures. Export must contain enough information to reopen a project
without the original browser: source and build settings when available, an included program image
for uploaded/compiled programs, or a stable verified bundled-program reference. A file name alone
does not preserve an uploaded program. Validate versions, endpoints and component capabilities on
import; never silently discard unknown parts or wires. Restore paused and revalidate before Run.

## 3. Simulation architecture

Keep rendering separate from the authoritative simulation. The circuit coordinator, MCU adapter,
terminal models, electrical solver and diagnostic checks should share simulated time in a worker.
The page sends edits/interactions and receives snapshots for display.

The existing ~33 ms display frames and capped trace edges are not suitable as electrical feedback.
Process GPIO/mode/pull-up changes and peripheral events at their simulated timestamps; solve
affected circuitry before the MCU's dependent input sample or ADC conversion. Preserve event
ordering under pause, instruction stepping, different speed settings and reset.

For the initial component set, investigate a bounded, quasi-static circuit solver: resistive
networks plus explicit diode/LED/transistor switching models, re-solved on electrical events.
Quasi-static means this does not model capacitance, inductance or transistor storage/transients.
Document the supported envelope. PWM is processed as transitions for electrical feedback; visual
LED brightness may be averaged separately. Unsupported analog operation must be identified.

Phase 1 selects a bounded custom PWL kernel as the basis for this initial quasi-static scope,
using explicit mathematical test models. See the [decision and limits](circuit-phase1.md).
The comparison with ngspice is architectural, not a benchmark: its native callbacks are documented,
but no browser build is installed or validated here. No new dependency is introduced. Physical
part calibration and broader analog behavior remain separate gates; DigitalJS is not an analog solver.

Requirements independent of the solver choice:

- Preserve floating/unknown states and contradictory drivers rather than choosing an arbitrary bit.
- Resolve shorts and incompatible ideal supplies before numerical solving.
- Check raw voltages/current against sourced limits before clamping or passing values to avr8js.
- Model output drive and input thresholds within a documented envelope; do not invent precision
  unsupported by the model. Check individual and aggregate limits where applicable.
- Detect non-convergence, singular/underdetermined networks, unsupported feedback and resource
  limits. Pause with a diagnostic; invalidate affected readings instead of retaining stale values.
- Use bounds on computation and supported circuit size so the UI remains responsive. Establish
  actual limits by measurement in the feasibility phase, and report exceeded limits to the user.
- Pause atomically at an electrical edit, compile and validate the new netlist, and discard results
  from old revisions. Resuming uses the accepted revision. Reset remains an explicit action.

## 4. UART terminal

The first device is a virtual logic-level UART instrument, not an RS-232 voltage interface.
Its TX, RX and ground must connect through the same electrical nets as other components.

The existing USART hooks expose bytes, not an already working physical serial link. The adapter
must account for transfer start, bit timing, UART configuration, pin ownership and receive sampling.
Sending a byte directly to the MCU regardless of wiring is not acceptable. Check and report
unconnected ground, undriven RX, output contention, framing/configuration mismatch and receive
overrun where detectable. Clearly separate observed evidence from a guessed correction.

Initially document an explicit supported hardware-UART configuration envelope. Either implement
other modes correctly or explain that they are unsupported. Do not advertise arbitrary baud/framing,
SoftwareSerial, USART register error behavior or bit-accurate analyser traces before validation.
Display traces must distinguish any reconstructed protocol representation from measured net edges.

## 5. No silent detected failures

Every detected issue becomes structured diagnostic data: stable code, severity, affected objects/
terminals/nets, simulated time, observation, likely consequence, corrective hint, evidence/citation,
and circuit revision. Separate known faults from possible causes and model limitations.

Examples of intended diagnostic coverage (texts/limits still need source-page validation):

| Situation                                     | Required response                                                                                               |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Floating input or indeterminate voltage       | Identify the input and explain a possible pull-up/pull-down or connection; no silent low.                       |
| LED does not conduct under present conditions | Show orientation, drive and current observations with relevant checks; do not claim intent is known.            |
| Missing return path                           | Highlight relevant disconnected nets and suggest checking ground/return wiring.                                 |
| Excess current or component operating limit   | Pause/prevent run as appropriate; show the measured value, limit and affected component with a correction hint. |
| Conflicting outputs or supply short           | Block/pause, identify the conflict and highlight both drivers or supply path.                                   |
| UART cannot receive correctly                 | Explain the observed wiring/configuration/framing problem and suggest concrete checks.                          |
| Unsupported circuit/model or failed solve     | Explain the limitation and invalidate affected readings; do not claim the circuit is correct or broken.         |
| Save/import/program error                     | Keep the user's work where possible and report the failure and recovery action.                                 |

A deliberately open switch or unused pin is not automatically a mistake. Explain observed states
when they matter, and use guided-exercise expectations when available. The simulator cannot infer
the intended circuit from appearance alone. Say 'no issues detected within this model' rather than
promising error-free hardware.

Keep active issues visible in a persistent panel, with selectable object highlights, accessible
announcements and a resolved history. Deduplicate repeated identical events without concealing
active problems. Never rely on a transient toast, color alone, or a console message. Learner-facing
electrical explanations and hints must use the repository's cited-content validation.

## 6. Delivery sequence and acceptance gates

Follow the repository's phase-by-phase workflow: stop and summarize after each approved phase.
These are proposed new phases; they do not silently reopen existing paused work.

1. **Feasibility and sources.** Validate solver correctness and UART timing on a small headless
   harness after implementation authorization. Source candidate part definitions. Benchmark a
   representative circuit with PWM and UART together. Resolve the solver/build/licence decision,
   measurable accuracy tolerances, timing limits and supported size before committing to rollout.
2. **Project and connections.** Versioned schema, net compilation, breadboard groups/occupancy,
   electrical vs layout revisions, undo/redo, autosave/import/export and persistent diagnostics.
   Test connection identity and exact save/reload equivalence before rendering complexity.
3. **3D assembly.** Movable Uno, supported component visuals, snapping, terminal-based wires,
   modes, selection and whole-circuit framing. Verify a moved/rotated assembly retains connectivity
   and an underside view remains available. Label incomplete simulation support explicitly.
4. **Basic electrical behavior.** Resistors, switches, pots, LEDs, diodes, power/ground and MCU
   GPIO/ADC coupling. Test voltage dividers, pull-ups, LED current, PWM, shorts and floating inputs.
   Every planted supported fault must produce an explanation/hint with the right affected objects.
5. **NPN switching.** Validate off/on/saturation behavior and base/load current against reference
   cases within the chosen model's envelope. Diagnose pin mistakes and overloads where detectable;
   do not present an unvalidated amplifier as a supported circuit.
6. **Wired UART instrument.** Validate communication in both directions, timing, missing/miswired
   links, framing/configuration mismatches and overload/receive errors. Prove no direct serial
   bypass. Verify board instruction stepping and circuit stepping stay coherent.
7. **Complete learning workflow.** Guided working and broken examples, source citations, exports
   reopened in a fresh browser, accessibility, desktop operation, documentation and budgets.
   The owner explicitly discontinued further phone-display checks when authorizing Phase 5.

Test with both deterministic unit/headless cases and Chromium interaction tests. Compare numerical
results against independent analytical/reference cases, not a second copy of the implementation.
For timing, verify the same result at different simulation speeds and under pause/resume. No
successful demo alone establishes general analog or UART correctness.

## 7. Later scope

Pico integration, two programmable boards with a shared scheduler, SPI/I²C peripherals, capacitors,
MOSFETs, motors, amplification and broader analog/transient simulation follow separately. A saved
project format and terminal interface should permit them, but their behavior is not part of the
first release. Physical wire tension, collision physics and component destruction are also outside
the initial model.

The scoped workspace appears feasible from the current architecture and source inspection.
Performance and numerical/UART fidelity remain implementation risks to resolve in phase 1, not
facts established by this plan. Nothing here guarantees real-time execution or universal fault
detection for arbitrary circuits.
