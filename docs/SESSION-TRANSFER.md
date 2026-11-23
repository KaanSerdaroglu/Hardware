# Hardware Explorer: start here in a new session

Updated 23 November 2026. This is the continuation brief for an LLM without the prior conversation.
It supersedes the old session-transfer text. Detailed architecture remains in [PROJECT.md](PROJECT.md),
historical delivery decisions in [HANDOFF.md](HANDOFF.md), and accepted circuit requirements in
[the circuit workspace plan](circuit-workspace-plan.md).

## 1. Current position and how to resume

**Circuit workspace Phases 1–5 are implemented. Phase 6, wired UART, is next but has not been
requested yet.** The current user request is to prepare this handoff, not to start Phase 6.

At the start of this documentation task, the working tree was clean and HEAD was:

```text
23fdc44 Phase 5 NPN Switching V1 Completed
69001c7 Phase 4 Electrical Simulation V1 Completed
c44c56c Phase 3 3D Model V1 Completed
2b5f9c2 Phase 2: component additon NOT 3D
```

These are observed repository commits, not commits made by the assistant. Recheck `git status` and
recent history in the next session; do not assume this snapshot remains current. Phase 5 is delivered
and committed, but that does not authorize the next phase or establish that every manual check passed.

To resume:

1. Read the latest user request, root `AGENTS.md`, `CLAUDE.md`, and this file. Inspect working-tree
   changes before editing; preserve the owner's work.
2. Read the circuit section of `PROJECT.md`, the approved circuit plan and the latest phase delivery.
   For Phase 6, also read the UART references in section 6 below and inspect the actual implementation.
3. Implement only the requested phase or fix. The approved plan settles product scope; investigate
   engineering facts locally before asking questions. Raise a material scope change with the owner.
4. Verify the changed behavior and required checks, update the relevant docs, then deliver a short
   explanation of additions and concrete visual test steps. Stop for the owner to test and commit.

**Phase numbering is easy to confuse:** the original app release plan has phases 0–11, with Ask
as original phase 3. The active circuit-workspace extension has its own phases 1–7. “Phase 6” in
this conversation means wired UART, not the original live-tracer phase, which is already implemented.
Old delivery documents say “stop before the next phase”; those are historical checkpoints, not
instructions to roll back later completed work.

## 2. Project idea and existing application

Hardware Explorer is a free, open-source learning tool for understanding hardware from physical
boards down to chip blocks, registers and executing programs. Learners should be able to inspect
what a component is, how it connects, what the code does, and why a circuit works or fails. Teaching
explanations cite source pages, and simulations disclose their approximations.

The core application runs in the browser and is served as a static site. It uses React/TypeScript,
Vite, Three.js through React Three Fiber/drei, Zod, Web Workers, Vitest and Playwright. Consult
`package.json` for current versions and commands rather than adding dependencies from memory.

Already implemented outside the new circuit workspace:

| Area                  | Existing capability                                                                                                                                                                                               |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Uno lab (`#/mcu`)     | Clickable 3D board, cited part/pin cards and PDF viewing, ATmega328P simulation with avr8js, precompiled demos and uploaded HEX, source stepping, pin/register tracing, direct Serial monitor and logic analyser. |
| Chip explorers        | ATmega328P blocks/register bits/pins and live state; RP2040 blocks and the registers used by its demos.                                                                                                           |
| Uno compiler          | In-browser avr-gcc WebAssembly, editable sketches and portable compiled HEX; source pipelines are under `tools/compiler/`.                                                                                        |
| Pico lab (`#/pico`)   | RP2040 simulation with rp2040js, official-source 3D geometry and precompiled demos. No Pico in-browser compiler.                                                                                                  |
| Logic lab (`#/logic`) | Verilog synthesis with Yosys, DigitalJS simulation/waveforms, guided peripheral-building lessons, iCE40 placement/routing with nextpnr. The FPGA view does not simulate the configured physical FPGA.             |
| Learning/site         | Guided tours, citation/content validation, licences, offline/installable support and established light/dark styling.                                                                                              |
| Ask                   | Datasheet question-answering code exists but is paused and hidden. See section 9; it is not part of the current circuit phase.                                                                                    |

The new circuit workspace at **`#/circuits`**, reached through **Circuit projects**, extends this
idea: assemble actual 3D component representations, connect their named terminals with wires or
breadboard contacts, execute a microcontroller program, inspect electrical behavior, and get
persistent explanations and correction hints. The existing board explorers remain separate;
their direct Serial monitors must retain their established behavior.

## 3. Owner preferences and working rules

These preferences persist across sessions:

- **Never commit or push.** The owner tests and makes commits. Deliver one authorized phase at a
  time, stop afterward, and wait for an explicit request for the next phase.
- After every phase, briefly state what was added and how to verify it visually. A developer test
  list alone is insufficient; give the actual page, controls, example and expected visible result.
- **No further phone-display checks.** This explicit Phase 5 instruction supersedes older plan and
  delivery text asking for phone testing. Keep desktop and accessibility verification relevant.
- **Announce every external web request beforehand**, with its purpose. Before actual downloads
  (packages, PDFs, assets, models, toolchains), list items and official sources and obtain approval.
  Announcing a web lookup is not download approval. Prefer committed sources/local documentation.
- Before work, recommend **Astra medium or high** as appropriate. Medium is sufficient for routine
  documentation; high was recommended for simulation work and is appropriate for the UART timing
  bridge. A recommendation is not a claim that the session's actual model has changed.
- The owner requested Matt Pocock's **grill-me** workflow. The installed equivalent is
  `mattpocock-skills:grilling` (discover its current `SKILL.md` through the skill catalog). Q1–Q16
  were answered and the plan approved. Do not repeat that interview for settled scope. Use the
  skill for genuinely new design decisions; investigate factual codebase questions first.
- **No silent detected failures, however small.** Show what was observed, affected objects, likely
  consequence where supported, and correction hints. Distinguish a wiring problem from an unsupported
  model or numerical failure. Keep active findings visible and retain resolved history. Severe faults
  stop/prevent execution; unknown measurements must not become plausible zeroes or stale readings.
- Tell the truth about provenance: official CAD-derived geometry, imported manufacturer meshes,
  generated illustrations and authored electrical approximations are different things.
- Read the existing architecture before building. Continue useful authorized work inside the
  container; the owner explicitly rejected stopping merely because an inner sandbox was unavailable.
- Follow `CLAUDE.md` for dependency review, official sources and citations. Keep the quiet design:
  paper/panel backgrounds, gold selection, sentence case and existing typography/styles.

The owner approved a curated library and bounded simulator, not universal electronics simulation
or a guarantee of detecting every possible mistake. A clear “unsupported” result is legitimate;
silently narrowing agreed behavior or presenting unsupported behavior as accurate is not.

## 4. Settled circuit-workspace decisions

The full Q1–Q16 mapping is in [the approved plan](circuit-workspace-plan.md). Key constraints:

- One already-powered **Arduino Uno** plus components first. Pico and multiple programmable boards
  follow separately. Model external GPIO/supply pins and limits, not USB/regulator power selection.
- Free wiring plus guided examples. Components include resistors, LEDs, buttons, potentiometers,
  diodes, an NPN switch, a breadboard, wires/junctions and an explicitly virtual UART instrument.
- Components move on a flat work surface and rotate vertically. Explore/Arrange/Wire are distinct
  modes; empty-space gestures control the camera. Full underside orbit and explicit views matter.
- Wires connect stable terminal identities and follow component movement, with editable bend points.
  A visual wire crossing is not a junction. No tension/collision physics or accidental unplugging.
- Breadboard contact groups and occupancy are electrical facts of the declared virtual layout.
  Moving a breadboard carries inserted parts. Rebinding holes is an explicit electrical edit.
- Layout edits keep execution running. Electrical topology/value edits pause and retain CPU state.
  Buttons and pot positions operate live. Program changes, imports, New and Reset restart the CPU.
- Autosave, undo/redo and portable export/import preserve projects/programs, not CPU snapshots.
  Restore is paused. Uploaded HEX is embedded; bundled images are identified and hash checked.
- In the circuit workspace, **Serial must travel through the wired UART instrument**. Missing or
  incorrect wiring cannot be bypassed by sending bytes directly to the MCU. The older explorer's
  direct monitor remains separate.
- Voltage is relative to circuit ground; current needs a stated direction. Preserve the logic
  analyser, and keep authoritative electrical events independent of display sampling.

## 5. Circuit delivery status and implementation map

| Phase                  | Status and implementation                                                                                                                                                       | Detail                                                                  |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| 1: feasibility         | Done. Bounded PWL solver and sampled-UART proof, reference/fault cases, generated local report. Proof UART is not the production instrument.                                    | [Phase 1](circuit-phase1.md), [source audit](circuit-phase1-sources.md) |
| 2: project/connections | Done. Versioned schema, net compilation, occupancy, revisions, transactional edits, undo/redo, autosave/import/export, form controls. UART can be placed/wired as a saved plan. | [Phase 2](circuit-phase2.md)                                            |
| 3: 3D assembly         | Done. Movable/rotatable Uno and parts, snapping previews, terminal picking, routed wires, camera controls, form equivalents and graphics fallback.                              | [Phase 3](circuit-phase3.md)                                            |
| 4: electrical behavior | Done. Worker-based resistors/buttons/pots/LEDs/diodes, GPIO/PWM/ADC coupling, readings, LED glow, live controls, diagnostic history and five examples.                          | [Phase 4](circuit-phase4.md)                                            |
| 5: NPN switching       | Done and committed. Grounded-emitter switching, base/collector/emitter currents, operating points, wiring/overload diagnostics and two more examples.                           | [Phase 5](circuit-phase5.md)                                            |
| 6: wired UART          | **Next, not started in production.** Bidirectional communication through real project nets, validated timing/ownership/error handling.                                          | Section 6 below and approved plan                                       |
| 7: learning workflow   | Pending. Guided working/broken examples, citations, portable fresh-browser round trips, accessibility, desktop verification, documentation and performance/resource budgets.    | Approved plan; phone checks explicitly removed                          |

Important files for continuation:

| Responsibility                                                       | Where to look                                                                           |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Project schema and capabilities                                      | `app/schemas/circuit.ts`, `app/lib/circuit/catalog.ts`                                  |
| Net compilation / import-export                                      | `app/lib/circuit/project.ts`                                                            |
| Transactional state / revisions / persistence                        | `app/lib/circuit/session.ts`                                                            |
| Coordinates, terminal anchors, snapping                              | `app/lib/circuit/geometry.ts`, `modelSources.ts`                                        |
| Forms and project page                                               | `app/routes/CircuitProjectPage.tsx`                                                     |
| 3D assembly and component models                                     | `app/components/circuit/CircuitWorkspace.tsx`, `CircuitScene.tsx`, `ComponentModel.tsx` |
| Run controls / readings / history                                    | `app/components/circuit/CircuitSimulation.tsx`                                          |
| Worker lifecycle / stale-result rejection / verified program loading | `app/lib/circuit/electrical/client.ts`, `worker.ts`, `types.ts`                         |
| Authoritative simulation and MCU integration                         | `app/lib/circuit/electrical/runner.ts`                                                  |
| Net-to-device adapter, GPIO drive, limits                            | `app/lib/circuit/electrical/network.ts`, `pins.ts`                                      |
| Shared numerical kernel                                              | `app/lib/circuit/electrical/solver.ts`; `tools/circuit/solver.ts` re-exports it         |
| NPN profile / operating diagnostics                                  | `app/lib/circuit/electrical/npn.ts`                                                     |
| Unknown-input tracking                                               | `app/lib/circuit/electrical/inputValidity.ts`                                           |
| Portable example projects                                            | `app/lib/circuit/electrical/examples.ts`                                                |
| Cited model assumptions                                              | `content/circuit/electrical.json`, `app/schemas/circuitElectrical.ts`                   |
| Existing Uno and direct serial behavior                              | `app/lib/sim/uno.ts`, `engine.ts`                                                       |
| Isolated UART proof                                                  | `tools/circuit/uart.ts`, `uno-proof.ts`, `tests/unit/circuit-proof.test.ts`             |

### Invariants and current limits

Rendering is not authoritative. GPIO/mode/pull-up changes and dependent reads must resolve against
simulation time. The roughly 33 ms UI snapshots and capped 512-edge trace are display data, never
an electrical feedback source. Feedback has a 32-round settling bound. Invalid revisions/generations
cannot replace current results. Ordinary edits preserve the paused CPU; reset semantics are explicit.

The custom quasi-static kernel handles resistive networks and piecewise-linear junctions. Production
limits are 32 nodes and 64 independent branches, including MCU drivers and two per NPN, with bounded
80-iteration solving. Residual tolerance is 1e-9 A and Newton voltage-step tolerance 1e-7 V. Unused
breadboard holes do not consume capacity. Singular networks remain unknown; no hidden leakage is
added. Numerical accuracy of these equations does not establish physical model accuracy.

Editor limits (64 components, 512 wires/insertions, etc.) are separate from solver limits. Read the
schema rather than equating a valid saved project with a simulatable one. Named terminals and net
identity must survive movement, rotation and serialization.

Phase 4 supports nominal GPIO drive/pull-ups and single A0–A5 ADC conversions within its declared
envelope. Unknown consumed digital inputs stop rather than becoming low. `inputValidity.ts` handles
bounded masking and interrupt save/restore cases; it is not general symbolic AVR execution. Unsupported
UART/SPI/I²C and other detected out-of-envelope peripheral use currently stop visibly.

Phase 5's NPN is a conservative **grounded-emitter switch**, not a validated amplifier or imported
SPICE model. The 10:1 collector/base budget is not physical active-region gain. Its envelope is
0–5 V forward operation, 5 mA base, 50 mA collector and virtual 100 mW dissipation. Reference cases
are checked against the cited onsemi 2N3904 saturation bounds, whose physical tests are pulsed.
Read [Phase 5](circuit-phase5.md) before changing parameters or interpreting those bounds.

An undriven base or off collector connected only through an ideal off diode can be underdetermined.
The app explains this and stops with Unknown readings. The examples deliberately include visible
base pull-down and collector-load resistors. Do not “fix” this by silently inserting solver leakage.
Emitter followers/resistors, reverse operation, capacitance, storage time, heating, breakdown and
damage are outside the current model. Current directions and model limitations are visible in-app.

### Model provenance and underside views

Uno geometry is procedurally rendered from official Arduino Eagle CAD: outline, copper/net data and
package representations. It is not an imported complete official 3D mesh. Pico geometry is converted
from Raspberry Pi's official STEP model; colors are authored, and small passives missing from that
model are not invented as official geometry. Both explorer cameras can orbit underneath, with
explicit views and underside lighting. Preserve those capabilities.

Circuit component bodies/wires are generated illustrations with sourced package/pin references.
The breadboard's contact topology and formed-lead footprints are explicitly software-defined, not a
claim of universal manufacturer geometry. Keep visual meshes, terminal locations and electrical
models separate. Detailed provenance is in `modelSources.ts`, Phase 3 and PROJECT's board section.

## 6. Next phase: wired UART, when requested

The UART instrument already has a component definition, visual and TX/RX/GND terminals, plus saved
baud settings. **Placing/wiring it does not yet make it communicate.** `network.ts` rejects a connected
unsupported UART part, and `runner.ts` stops enabled UART/serial use. Some diagnostic strings still
say “Phase 4”; their behavior is still intentional through Phase 5. Update them with the integration.

Read these before designing the bridge:

- [Approved UART requirements](circuit-workspace-plan.md#4-uart-terminal).
- [Phase 1 MCU/UART findings](circuit-phase1.md#mcu-and-uart-integration-findings) and its timing limits.
- `tools/circuit/uart.ts` / `uno-proof.ts`, and the installed avr8js USART source.
- Existing `Uno` callbacks/input queue and `CircuitRunner` port listeners, input-validity hooks,
  peripheral checks, feedback settling and event scheduling. Verify callback timing locally.

The proof exhaustively sampled byte values at selected baud rates using finite precomputed 8N1
frames. Its real-MCU test is narrower. It does **not** supply production continuous-stream start-bit
synchronization, mid-frame electrical changes, pin multiplexing, oversampling/majority vote or complete
RX FIFO/error-register behavior. Its incoming-byte check reads the USART register in the harness,
not an end-to-end firmware echo. Do not treat proof success as Phase 6 completion.

Implementation/acceptance checklist for the authorized phase:

1. Define and publish an explicit virtual logic-level terminal specification: levels, ground,
   supported baud/framing and error behavior. It is not an RS-232 voltage interface. The proof uses
   synthetic thresholds; production values need justified sources or explicit virtual definitions.
2. Establish exclusive serial ownership for circuit mode. The explorer retains its direct monitor;
   the circuit mode must not have a second receiver or any path that bypasses project wiring.
3. Route transmitter symbols and receiver sampling through the electrical nets at simulated time.
   Handle GPIO/UART pin ownership and actual transfer timing rather than assuming byte callbacks
   already describe a physical TX waveform. Label reconstructed traces honestly.
4. Validate terminal→Uno and Uno→terminal through firmware. Broken TX/RX/ground, floating or
   indeterminate input, contention, unsupported framing, detectable baud/framing mismatch and
   receive-overrun/busy conditions need persistent evidence and correction hints. Advertise only
   firmware-visible error flags and UART modes that are implemented and tested.
5. Preserve worker bounds, revision invalidation, instruction stepping, pause/resume, Reset and
   electrical edit semantics. Compare deterministic results across step chunk sizes/speed settings;
   rendering/trace truncation must not change electrical reception.
6. Add portable working/broken examples and desktop tests proving no serial bypass, then update the
   architecture, simulation-difference and delivery docs. Stop for owner testing and commits.

This is feasible within a bounded profile; arbitrary electronics or all UART modes are not promised.
Raise an agreed-scope change rather than silently dropping a requirement. Recommend Astra high for
this phase; do not start it merely because the next-session handoff lists these steps.

## 7. Verification baseline and practical test guidance

Phase 5's recorded final results, before this documentation-only task:

- **304 unit tests passed, one existing skip** across the full suite.
- **14 desktop browser tests passed** across circuit assembly, electrical, project and NPN workflows.
- Production build, TypeScript, ESLint, cited-content checks and changed-file formatting passed.
- `npm run check:circuit`: **32 cases / 73 checks passed**.
- Desktop assembly, operating-point and overload screenshots were inspected. Phone checks were
  excluded. This is a scoped browser-suite result, not a claim that every site E2E test was rerun.

Useful installed-tool commands (recheck `package.json`/Playwright configuration if changed):

```sh
npm run dev
npm run lint
npm run typecheck
npm test -- --maxWorkers=1
npm run check:content
npm run check:circuit
npm run build
npm run test:e2e -- tests/e2e/circuit-npn.spec.ts tests/e2e/circuit-electrical.spec.ts tests/e2e/circuit-project.spec.ts tests/e2e/circuit-assembly.spec.ts --grep-invert 'phone|narrow screen' --workers=2
```

Run the full unit suite separately from browser tests. The existing Pico UART timing test previously
timed out under competing browser load, then passed alone and in a sequential full run. Inspect test
names/content before broader browser selections: the grep exclusion above covers these selected
files, not every possible mobile test elsewhere. Use installed Prettier on changed files; avoid
unrelated repository-wide reformatting. A documentation-only change needs documentation checks,
not a repeat of simulation benchmarks.

Quick Phase 5 visual check: open **Circuit projects**, load **NPN switch**, Run and press the live
pushbutton. Expect **Saturated switch**, VCE about **0.1163 V**, and LED current about **3.2512 mA**;
release gives Off and zero LED current. **NPN weak base drive** explains the problem. Changing its
Base resistor to **2200 Ω** corrects it; **10 Ω** triggers overloads and disables Run; Undo restores
valid operation. More steps: [Phase 5 walkthrough](circuit-phase5.md#try-it-visually).

## 8. Environment and documentation discipline

The recent sessions ran inside the container at `/workspace`, with Node 22+, dependencies and
Chromium already present. Confirm availability locally before attempting installations. Some tool
calls failed in the inner bubblewrap sandbox even though the container remained usable; authorized
commands succeeded through the tool's reviewed `require_escalated` mode. That is an observed
workaround, not permission to bypass a future rejection or a claim that the container is unavailable.
Use the current environment's approval rules and explain any genuine blocker precisely.

Network access is restricted. Host firewall changes, downloads and new dependencies remain separate
approval concerns. Existing node modules, source files and committed assets are enough for the
current tests. Do not download a browser/toolchain merely because a wrapper sandbox failed.

Keep responsibilities clear:

- This file: current resumption context, owner preferences and the next authorized-work boundary.
- `PROJECT.md`: current architecture/capabilities; update the matching section with feature changes.
- `HANDOFF.md`: dated phase history and decisions; earlier checkpoints remain historical.
- `circuit-workspace-plan.md`: accepted product scope and phase acceptance gates.
- `circuit-phaseN.md`: delivered implementation, evidence, limitations and visual walkthrough.
- `simulation-differences.md`: departures from real hardware and their visible consequences.

When changing learner-facing content, preserve source-page citations and content validation. Check
local source metadata before using a document revision; a page number from one datasheet revision
must not be attached to another. Generated `public/generated/` feasibility output is ignored;
commit-worthy sources are the generator/tests, with commits performed by the owner.

## 9. Later work and unrelated open items

After wired UART, Phase 7 completes the learning workflow described above. Beyond that, separately
scoped possibilities include Pico circuit integration, multiple programmable boards with a shared
scheduler, SPI/I²C peripherals, capacitors, MOSFETs, motors, amplification and broader analog/transient
simulation. Wire mechanics, collision physics and destruction are outside the initial scope.
A general SPICE integration was considered but not installed or benchmarked; the current PWL
approach was chosen for the bounded initial component library.

**Ask remains paused.** Earlier evaluation found the right page in the top five for only 29/40
questions against a 36/40 target. Code remains, but no production search index was built in that
recorded state. Its current design uses Python offline pipelines and ONNX tooling, not the obsolete
Transformers.js plan in the former transfer file. Read [ask.md](ask.md), PROJECT's Ask section and
the latest HANDOFF notes before resuming it; verify caches/models locally rather than assuming they
exist in a new container. Do not reopen Ask as part of circuit Phase 6.

Original-release owner review, draft content checks, release tags and deferred manufacturer sources
are documented in PROJECT/HANDOFF. They are separate from circuit implementation and are not newly
authorized by this handoff. The next assistant should follow the owner's latest requested task,
using this file to avoid repeating settled design work or overlooking constraints.
