# Circuit workspace Phase 4: basic electrical behavior

This delivery adds browser-worker simulation to `#/circuits`. Stop here for the owner to test
and commit; NPN switching and wired UART are subsequent deliveries. No dependency or downloaded
asset was added. Existing board-explorer simulation and direct Serial monitors are unchanged.

## Try it visually

Run `npm run dev`, open **Circuit projects**, and use **Example circuit** below the 3D assembly.
Loading an example replaces the draft and is undoable. Export a draft first if you want a separate copy.

1. **Powered LED**: load it. The LED glows and the branch-current table shows **10 mA** through
   the 330 Ω resistor and LED. Click **Inspect net** to highlight its connected terminals in 3D.
2. **Voltage divider**: load it. The midpoint connected to A0 reads **2.5000 V**; each resistor
   carries **2.5000 mA**. A notice explains that this analog voltage is between guaranteed digital
   levels; it is valid for an ADC but cannot be used as a definite digital bit.
3. **Button and GPIO**: load it, click **Run circuit**, then **Press Pushbutton**. The external
   LED lights and carries about **9.3151 mA**. Release it and the current becomes zero. The bundled
   Arduino sketch runs real instructions, including its timer interrupts. The live control is a
   latched press/release toggle, usable with a keyboard as well as a pointer.
4. **Potentiometer and ADC**: load and Run. At 50% position the last sample is **2.5000 V → 512**.
   Move the live slider to 75%: it becomes **1.2500 V → 256** without pausing. Position increases
   from terminal A toward B, and this example connects A to 5 V. Pause, step, and Reset to compare
   simulated time; Reset clears the last conversion. Reload restores the pot position, paused at
   time zero. The small generated ADC program is included as readable assembly plus HEX in export.
5. **PWM LED**: load and Run. The bundled Fade sketch drives D6. Glow averages current over
   simulated time; instantaneous current alternates between zero and about 9.3151 mA. Open the
   **Digital logic analyser**, select PD6, and inspect transitions. Target speed may exceed the
   available host performance; watch simulated time rather than expecting wall-clock fade timing.
6. While running, move/rotate the Uno in Arrange mode and apply: execution continues and wires
   follow. Change a resistor value or disconnect a wire: execution pauses and measurements update.
   Use **Run circuit** to continue from the paused CPU state, or **Reset simulation** to restart it.
7. In **Powered LED**, use the named wire form to connect spare **Uno ICSP.2 (5V)** to
   **POWER.7 (GND)**. The short stops execution, clears invalid readings, explains the problem,
   and disables Run. Undo removes it, restores the 10 mA reading and moves the diagnostic into
   resolved history. A resistor changed to 1 Ω also exposes current/power-envelope diagnostics.

## Implementation

- `app/lib/circuit/electrical/network.ts` converts fixed project nets, live switch state and pot
  position into branches and fixed supply nodes. Exact pot endpoints are ideal ties. It uses
  disconnected-island solves so a floating island does not erase unrelated measurements.
- `solver.ts` is the existing Phase 1 bounded PWL kernel, extracted into the application. The
  engineering harness re-exports it. Fractional pot tracks extend its finite resistance floor
  from 1 Ω to 1 µΩ; exact zero sections are ties, never division by zero. No leakage is inserted
  to invent voltages for floating nodes. Capacity and numerical failures remain explicit.
- `runner.ts` owns one Uno and circuit at simulated time. Port listeners include timer overrides;
  feedback settles before dependent reads. An ADC callback captures channel/reference and schedules
  sample-and-hold separately from completion. Raw voltage is checked before quantization.
- `inputValidity.ts` permits partially unknown port bytes only when an immediate AND mask proves
  which bits are consumed. It tracks unknown bits through ordinary interrupt save/restore and
  defined operations without deferring interrupts. Uncertain consumption or unsupported data flow
  stops explicitly. This is a bounded validity check, not general symbolic AVR execution.
- `worker.ts` uses finite CPU work slices and 33 ms nominal display updates. Neither display
  snapshots nor capped trace buffers feed the electrical solver. Clocked feedback gets a 32-round
  settling bound at each timestamp; nonsettling feedback stops with unknown measurements.
- `client.ts` verifies bundled-image SHA-256 before HEX parsing, rejects stale generations, reports
  load/worker failures, bounds configuration wait time and recreates failed workers on Reset.
  It never sends a layout-only edit as an electrical reconfiguration. Program changes/restores
  reset the CPU; ordinary electrical edits preserve its paused state. Buttons are transient;
  pot positions are saved and undoable. Late loading responses cannot replace newer edits.
- `CircuitSimulation.tsx` exposes controls, examples, measurements, a compact digital analyser,
  affected-object selection and diagnostic history. The 3D LED cap glows from averaged current.
  Branch directions are stated; unknowns stay labeled. Active findings are retained alongside the
  last 100 resolved occurrences, with cycle/revision, observation, correction hint and source links.

## Model envelope and evidence

The in-app profiles in `content/circuit/electrical.json` are schema-validated by `check:content`.
They distinguish nominal teaching parameters from manufacturer specifications. These are generated
models, not imported manufacturer electrical models. All LED colors use the same red-reference
profile; color is visual only. Quasi-static behavior omits capacitance, inductance, noise, heating,
breakdown, damage and propagation delays. Numerical bounds and inherited peripheral limitations
are listed in [simulation differences](simulation-differences.md).

| Profile       | Implemented behavior                                               | Operating check                                                                          |
| ------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| Uno supplies  | Already powered, ideal 5 V and 3.3 V relative to GND               | Incompatible rails stop; 50 mA at 3.3 V; virtual 200 mA external-load budget at 5 V      |
| GPIO          | Nominal 25 Ω driver, 30 kΩ pull-up, global PUD honored             | 20 mA per output; conservative 100 mA total absolute GPIO current; opposing drivers stop |
| Digital input | Low ≤1.5 V, high ≥3 V; otherwise unknown at 5 V VCC                | Unknown consumed inputs stop; valid intermediate analog voltage is a notice              |
| Resistor/pot  | Ohmic branches, ideal endpoint ties                                | Virtual 0.25 W resistor / 0.1 W pot track budget, apportioned to track fraction          |
| Pushbutton    | Permanent pairs 1–2 and 3–4; released open, pressed 1 Ω            | Current appears in branch measurements; no bounce                                        |
| LED           | max(0, (Va−Vc−1.6)/10) A; matches the red reference point at 20 mA | 20 mA app envelope; reverse-bias notice                                                  |
| Diode         | max(0, (Va−Vc−0.6)/10) A; approximate 1N4148 forward behavior      | 100 mA app envelope; reverse-bias notice                                                 |
| ADC           | A0–A5, AVCC/internal 1.1 V, prescaler 128, single conversions      | Floating/out-of-range samples stop; saturation is reported                               |

Official web requests were announced in advance. No PDF files were saved in the repository.

- [Arduino Uno pinout, p. 1](https://docs.arduino.cc/resources/pinouts/A000066-full-pinout.pdf#page=1)
  supplies the board's 20 mA GPIO and 50 mA 3.3 V limits; copper mappings remain derived from the
  existing official CAD and [schematic](https://docs.arduino.cc/resources/schematics/A000066-schematics.pdf#page=1).
- The newer DS40002061B PDF could not be fetched by the web reader. Electrical thresholds were
  independently verified against Arduino's official hosted
  [Atmel-42735B ATmega328/P datasheet, p. 365](https://docs.arduino.cc/resources/datasheets/Atmel-42735-8-bit-AVR-Microcontroller-ATmega328-328P_Datasheet.pdf#page=365).
  The profile cites that exact revision rather than attaching its page number to another revision.
  Nominal 25 Ω and 30 kΩ values and the conservative aggregate budget are explicitly app choices.
- ADC timing/result references remain the existing DS40002061B content citations, pp. 249/256/257.
  Microchip's online ATmega328PB conversion-timing page was also inspected as corroboration,
  not substituted as the Uno's device reference. Prescaler phase, source impedance and reference
  settling remain documented approximations.
- [Vishay TLDR5800, rev. 1.9, p. 2](https://www.vishay.com/docs/83004/tldr5800.pdf#page=2)
  supplies the typical 1.8 V at 20 mA reference point. The app equation and 20 mA cutoff are a
  teaching profile; they are not the complete characteristic or the absolute maximum rating.
- [Vishay 1N4148, rev. 1.6, p. 2](https://www.vishay.com/docs/81857/1n4148.pdf#page=2)
  supplies forward-behavior context; the two-parameter app approximation and 100 mA cutoff are
  explicitly not a manufacturer SPICE model. Passive virtual ratings likewise do not certify
  the reference package shown in 3D.

NPN, wired UART, SPI/I²C, external power and broader analog behavior are not silently approximated.
Detected requests outside the supported profile report the limitation. This phase does not claim
to detect every possible wiring error or every unsupported AVR operation.

## Verification

Unit coverage includes numerical reference cases, source conflicts, floating islands, polarity,
current/power limits, exact pot endpoints, real button firmware with interrupts, ADC sampling and
latching, PWM averaging, trace truncation, unknown-byte validity, program-integrity failures,
late worker responses, loading/edit races, recovery, live revisions and restore semantics.
Browser coverage exercises visible measurements, short/undo, live ADC controls, button operation,
paused reload and narrow screens alongside the existing project and assembly regressions.

Final validation: 286 unit tests passed (one existing skip), 19 targeted browser checks passed.
Production build, ESLint, TypeScript and content validation pass. The existing Pico UART unit
test timed out while browser tests competed for CPU; it passed alone and in the sequential full
unit run. Desktop/phone simulation captures and the 3D LED view were inspected locally.
