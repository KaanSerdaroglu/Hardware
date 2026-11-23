# Circuit workspace: feasibility evidence

Research date: 23 November 2026. This is planning evidence, not a description of an implemented
feature. The associated proposal is [circuit-workspace-plan.md](circuit-workspace-plan.md).
Local investigation used the installed avr8js **0.21.1** source. No packages, CAD assets, SPICE
models, or prototype code were downloaded or installed for this investigation.

## Existing foundations and boundaries

The current Uno executes instructions and peripherals in a worker. Its external-part tray has
three predefined behaviors: LED brightness follows output duty, a button injects a Boolean input,
and a potentiometer injects an ADC voltage. These are not components connected through a circuit
solver. The worker protocol accepts serial text, digital input, and analog voltage commands;
there is no editable netlist, component library with electrical models, or circuit diagnostics
contract. Sources: [PartsTray](../app/components/sim/PartsTray.tsx),
[sketch schemas](../app/schemas/sketch.ts), [protocol](../app/lib/sim/protocol.ts).

`Engine` schedules display frames at roughly 33 ms intervals and bounds each worker slice to
25 ms of host time. `Uno.run()` executes whole instructions, calling `cpu.tick()` after each
instruction. Simulated CPU cycles, not display frames or wall time, therefore provide the useful
integration seam. Sources: [Engine](../app/lib/sim/engine.ts), [Uno](../app/lib/sim/uno.ts).

The existing logic analyser retains up to 2,000 edges per pin per frame, then substitutes a duty
band. That lossy display representation must not become the source of electrical or UART
simulation. New circuit events need to be processed before display reduction. Source:
[frame types and edge limit](../app/lib/sim/constants.ts), [Uno frame collection](../app/lib/sim/uno.ts).

The board explorer already maps header IDs to chip pins. Its geometry and the circuit's electrical
graph should remain separate: a terminal's mesh coordinates place a wire endpoint, while its
stable ID determines connectivity. The existing board nets describe fixed board wiring; adding
external wires requires a separate project circuit graph. Sources: [board model](../app/lib/board.ts),
[lab mapping](../app/lib/lab.ts), [project architecture](PROJECT.md#7-the-microcontroller-lab).

## UART: integration needs more than byte forwarding

The installed USART implementation has the following behavior:

- `onByteTransmit` runs synchronously when firmware writes UDR. This is a transfer-start hook,
  not a notification that the last stop bit reached the receiver. TX-complete and data-register
  flags are scheduled `cyclesPerChar` later.
- It exposes baud rate, frame length, parity, stop bits, enable states, and configuration-change
  notifications. These provide useful adapter inputs.
- It does not generate TX pin transitions or sample an RX GPIO waveform. `writeByte()` accepts
  an already decoded byte, returning `false` when receiving is disabled or busy.
- A normal `writeByte()` schedules reception completion after the receiver's own character
  duration. The immediate variant delivers the byte directly. An adapter that decodes a whole
  frame first must account for this distinction, or it would add reception latency twice.
- Frame-error, parity-error, and overrun bit constants exist, but inspection found no corresponding
  framing/parity/overrun error-setting implementation. Their presence is not evidence that these
  faults are simulated. The receive storage is a single byte, not a verified model of the complete
  hardware receive-buffer behavior.

Source: installed
[avr8js USART implementation](../node_modules/avr8js/dist/esm/peripherals/usart.js).
Version and upstream attribution: [package metadata](../node_modules/avr8js/package.json).

Today `Uno` routes the TX byte directly to its serial text buffer, queues text received from the
monitor, and feeds `writeByte()` when the receiver can accept it. This bypasses physical TX/RX/GND
wiring and terminal baud settings. Source: [Uno serial integration](../app/lib/sim/uno.ts).

**Design inference:** a credible wired UART instrument needs an explicit adapter that owns TX/RX
terminal behavior, schedules transmission in simulated cycles, resolves the connected circuit,
and receives according to the instrument's settings. The first proof must exercise both
directions and deliberate faults. Simply forwarding bytes after checking that a wire exists would
not demonstrate baud mismatch or malformed-frame behavior. Merely comparing configured baud
values for exact equality would also be insufficient: practical baud settings need a tested
timing model, not an arbitrary equality rule.

The feasibility proof must define supported frame formats, baud range, voltage thresholds, and
timing tolerance. It must expose disconnected ground, TX-to-TX contention, floating RX, mismatched
framing, disabled receivers, and rejected/dropped bytes where detectable. If firmware-visible
UART error flags are not implemented, that limitation must be explicit; do not claim complete
hardware UART fidelity or arbitrary-firmware compatibility.

## GPIO and ADC: avoid hiding the circuit's state

`AVRIOPort.addListener()` reports output-value changes and direction changes. `pinState()`
distinguishes output high/low from input and pull-up input. `setPin()` supplies a Boolean input
and can cause pin-change/external interrupts through the PIN register. For pins configured as
outputs, PIN is currently derived from the port's output value, not an externally loaded analog
voltage. Timer alternate functions use an internal override mechanism; the source explicitly
marks `timerOverridePin()` as internal. Source:
[avr8js GPIO implementation](../node_modules/avr8js/dist/esm/peripherals/gpio.js).

**Design inference:** the circuit adapter must track drive mode, weak pulls, alternate-function
ownership, and input sensing separately. It must preserve existing register hooks rather than
blindly overwrite them. A digital Boolean pin API cannot itself calculate resistor current,
loaded output voltage, a short, or electrical contention. Output impedance and pull-up strength
need documented model parameters and validity limits; floating/indeterminate states need explicit
representation before mapping a resolved voltage into the MCU's binary input.

The current Uno wrapper resolves a released input to its pull-up or low, and refreshes released
inputs in `frame()`. Analog inputs start at zero; `setAnalog()` silently clamps injected voltages
to 0–5 V. Circuit mode cannot reuse these defaults as if they were physical measurements. Keep
the raw circuit voltage and validity state, diagnose faults before any MCU adapter clamping, and
update relevant inputs at simulated-time events rather than waiting for a display frame. Source:
[Uno input and frame handling](../app/lib/sim/uno.ts).

`AVRADC` supports channel voltages, reference voltages, and an `onADCRead()` hook. Its default
handler samples the channel value when invoked, derives a quantized result, and schedules ADC
completion after `sampleCycles`. A custom hook must complete that operation correctly. This is
a useful synchronization point for circuit values; it is not an analog circuit solver. Source:
[avr8js ADC implementation](../node_modules/avr8js/dist/esm/peripherals/adc.js).

CPU clock events run when `tick()` observes their scheduled cycle has arrived; the inspected
implementation handles one due clock event per tick. Events can therefore be serviced after a
whole instruction, and simultaneous events need careful ordering. The proof must measure that
granularity against the supported UART/PWM rates and must not promise sub-instruction accuracy.
Source: [avr8js CPU clock scheduling](../node_modules/avr8js/dist/esm/cpu/cpu.js).

## Circuit solver choice: unresolved feasibility gate

For the agreed resistor, diode, LED, potentiometer, switch, and NPN-switch library, two options
remain candidates. The following comparison is a design assessment, not a benchmark result:

| Candidate                                                  | Reason to investigate                                                                              | What must be demonstrated                                                                                                                                                          |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A bounded quasi-static solver written for this application | Small supported device set; direct integration with the existing TypeScript worker and diagnostics | Correct node voltages, branch currents, nonlinear convergence, transistor switch behavior, GPIO feedback, PWM transitions, and explicit rejection of circuits outside its model    |
| A browser build of ngspice                                 | Existing general circuit-model infrastructure and a controllable native integration API            | Reproducible WebAssembly build, browser compatibility, required build licensing, bundle/runtime cost, cooperative scheduling, model compatibility, and practical MCU co-simulation |

Ngspice documents a native shared-library interface that accepts circuit netlists and exposes
control and feedback callbacks, including simulation results, stop/resume, and parameter changes.
This supports investigating integration; it does **not** establish that a browser WebAssembly
build, its performance, or the required scheduling bridge already works. Source:
[ngspice shared-library documentation](https://ngspice.sourceforge.io/shared.html), accessed
23 November 2026.

Ngspice's developer page describes mostly modified-BSD licensing with exceptions. A pinned build
and the particular included files/features need review before adding the dependency. This note
does not clear every ngspice build or third-party model for redistribution. Source:
[ngspice developer information](https://ngspice.sourceforge.io/devel.html), accessed
23 November 2026.

Neither candidate has been implemented, installed, or benchmarked here. A custom solver should
not be selected merely because the initial component list is short. The proof must cover
singular/floating networks, contradictory ideal sources, near-threshold states, nonlinear
non-convergence, and runtime limits. Failed convergence must invalidate dependent measurements
and stop progress with a diagnostic, never reuse stale numbers as valid current results.

## Component provenance

Diotec's official 2N3904 page provides a datasheet and SPICE-model link for a TO-92 NPN transistor.
The root research found inconsistent current figures between the product heading and a
technical-data field. Consequently, this is a candidate source, not a selected component rating:
use a revisioned manufacturer datasheet and inspect the actual model before defining limits.
Model compatibility and redistribution permission remain unverified. Source:
[Diotec 2N3904 product page](https://diotec.com/en/product/2N3904.html), accessed 23 November 2026.

Appearance, terminal mapping, and electrical behavior require separate provenance. A CAD mesh
does not prove a pin's electrical identity or supply a simulation model. Specific package
dimensions, orientation, terminal numbering, electrical limits, and model assumptions need
review together. Procedural geometry from documented package dimensions remains an option;
manufacturer assets must not be assumed freely redistributable merely because they can be
downloaded. This is a proposed asset-selection rule, not a completed asset audit.

## Diagnostics and proof requirements

The user requires every detected circuit problem, large or small, to be reported with an
explanation and corrective hints. This is an agreed product requirement. Proposed implementation:

- Keep stable diagnostic codes, severity, affected terminals/components, simulated timestamp,
  observed values and thresholds, a short explanation, and actionable hints.
- Separate confirmed electrical errors, suspect conditions, and unsupported/indeterminate
  behavior. Do not infer that every open switch or unused pin is a wiring mistake.
- Report when a floating input is used or when unresolved voltages prevent a valid measurement;
  never display a default zero as an established electrical result.
- Preserve an issue's first occurrence and latest evidence, group repeated reports, and mark
  resolved issues. Grouping must not silently drop distinct problems.
- Pause for conditions that invalidate continued simulation; retain nonblocking warnings so
  users can inspect the modeled result. Do not present simulated thermal damage as implemented.
- Cover numerical failures, queue limits, unsupported settings, and import/model-version errors
  as well as electrical faults. Every hint should be grounded in the detected evidence.
- Before implementation, define reference circuits and fault-injection tests: resistor divider,
  LED with current-limiting resistor, reversed LED, released button with/without pull-up,
  potentiometer into ADC, NPN switch with base resistor, supply short, opposed outputs,
  disconnected ground, valid UART echo, baud/framing mismatch, and disabled/busy receiver.

Learner-facing diagnostic explanations must follow the repository's source-page citation rule.
This planning note is not a substitute for those component-specific source checks. Sources:
[CLAUDE.md](../CLAUDE.md), [content rules](PROJECT.md#6-content-and-citations).
