# Circuit workspace phase 1: source and integration audit

Audited 23 November 2026 against the local checkout and installed avr8js 0.21.1. This is
engineering evidence for the feasibility harness, not a learner-facing component catalogue or a
claim that physical part models have been validated. The separate
[circuit workspace plan](circuit-workspace-plan.md) defines the intended feature.
No packages, models, CAD files or datasheets were downloaded for this audit.

## Evidence levels

- **Verified local primary source:** a committed official PDF/CAD file or installed package source
  was read. PDF/CAD hashes below were recomputed and match the repository's provenance records.
- **Existing citation, not reverified:** the repository contains a datasheet page reference and
  excerpt, but that full document is absent in this checkout. Such references identify the next
  source check; they do not establish that a new numerical model has been verified.
- **Candidate:** a manufacturer product page was inspected by the coordinating research agent.
  Revisioned dimensions, terminal order, electrical model and redistribution terms still require
  their own checks before selecting a physical variant.
- **Synthetic:** parameters chosen to exercise a mathematical solver. Agreement with an
  analytical answer checks that mathematical model, not a manufacturer's part or its accuracy.

## Official files available locally

| Source                                                                                                | Verified identity                                                          | Use and limits                                                                                                                                                                                                                                                  |
| ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Uno Rev3 schematic](../public/datasheets/arduino-uno-rev3-schematic.pdf), page 1                     | SHA-256 `2c1041200352485393108e03c5117a07d4ea03954654485526c2c56cd01f7a42` | ATmega328P-PU, 16 MHz resonator, power/header net names, PD0 RXD / PD1 TXD and RN4 serial connections. Page 2 supplies the Arduino CC BY-SA 4.0 notice.                                                                                                         |
| [Uno Rev3 pinout](../public/datasheets/arduino-uno-rev3-pinout.pdf), page 1; updated 12 November 2026 | SHA-256 `66b56b7b48acbb8215089756670e1a924abcf934e755baee7056fbc0ff0fb865` | Arduino explicitly specifies maximum **20 mA per I/O pin** and **50 mA on +3.3 V**; maps D0/RX to PD0, D1/TX to PD1, A0–A5 to PC0–PC5. These are board guidance, not a substitute for MCU absolute maxima, grouped currents or voltage/current transfer curves. |
| [UNO-TH_Rev3e.brd](../tools/sources/arduino-uno-rev3e/UNO-TH_Rev3e.brd)                               | SHA-256 `599de43d9f8a0e1474564f75c732b474fee696529cf7f0cb38ab2511b51261f3` | Official board outline, component placements and pads; existing generator already derives the application's board geometry.                                                                                                                                     |
| [UNO-TH_Rev3e.sch](../tools/sources/arduino-uno-rev3e/UNO-TH_Rev3e.sch)                               | SHA-256 `f44b5a90b74757e91477fb3adb776ffc556d9ea5dd8cc6ef3c79c1bbba0aee23` | Existing pin names and fixed board connectivity; reuse stable header identifiers instead of deriving electrical identity from mesh coordinates.                                                                                                                 |

PDF text was read using the existing `pdfjs-dist` dependency; no PDF tool installation was needed.
Official URLs, retrieval commits and licensing are recorded in the
[datasheet registry](../content/datasheets/registry.json) and
[Uno CAD provenance](../tools/sources/arduino-uno-rev3e/SOURCE.md). The CAD was retrieved from
Arduino's official documentation at commit `6320ac6f0cf0`; its generated geometry is a CC BY-SA
4.0 derivative. The existing representation omits trademarked names/logos. A procedural component
mesh must similarly be described as a generated representation, not manufacturer-supplied CAD.

## ATmega328P source gaps and existing page references

The registry identifies Microchip **DS40002061B**, 653 PDF pages, SHA-256
`2d0513421f5bb82a5bcef015228d5412f0d9b4ada0c1356b7ded734e4c931e21`, at
[Arduino's official hosted copy](https://docs.arduino.cc/resources/datasheets/ATmega48A-PA-88A-PA-168A-PA-328-P-DS-DS40002061B.pdf).
The PDF `tools/sources/datasheets/atmega328p.pdf` and extracted text cache `tools/.cache/` are
absent. The [source note](../tools/sources/datasheets/SOURCE.md) records an earlier retrieval;
that historical note does not mean this checkout contains the document. It remains link-only,
not an approved asset for redistribution.

The following references already exist in [the chip content](../content/chips/atmega328p.json).
They were inspected as local content, **not independently rechecked against the absent PDF**:

| Topic                                           | Existing source-page reference                  | Implementation consequence to verify                                                                                                                                                   |
| ----------------------------------------------- | ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GPIO direction/output/pull-up modes             | pp. 84–86, sections 14.1, 14.2.1 and Table 14-1 | Distinguish input, input with pull-up, output low and output high; account for global PUD.                                                                                             |
| Synchronized pin reading                        | p. 86, section 14.2.4                           | A Boolean simulator input is not evidence of exact electrical sampling delay.                                                                                                          |
| USART ownership of PD0 and its pull-up          | p. 99, section 14.3.3                           | Hardware RX enable overrides direction; port APIs alone do not establish ownership.                                                                                                    |
| ADC voltage range/reference and sample-and-hold | p. 246, section 24.2; p. 257, Table 24-3        | Preserve raw voltage and validity before quantization; verify AREF/AVCC behavior independently.                                                                                        |
| ADC timing                                      | p. 249, section 24.4; pp. 258–259, ADCSRA       | Existing content states 13 conversion clocks, 25 on the first conversion, normal sampling 1.5 ADC clocks after start and 50–200 kHz for full resolution. Package timing differs below. |
| ADC transfer function                           | p. 256, section 24.7                            | Existing content states `Vin × 1024 / Vref`, with a 10-bit result.                                                                                                                     |
| UART framing/capability                         | p. 179, sections 20.1–20.2                      | Hardware supports more formats and buffering than the initial instrument may validate.                                                                                                 |
| UART baud generation                            | p. 181, section 20.3.1; p. 199, Table 20-7      | At 16 MHz, the cited 9600-baud example uses UBRR 103; use integer cycles per bit instead of the package's rounded baud getter.                                                         |
| UART receiver sampling                          | pp. 193–194, sections 20.8.1 and 20.8.3         | Hardware oversampling/majority vote cannot be advertised on the strength of a single ideal midpoint sample.                                                                            |
| UART receive buffering/errors                   | p. 200, section 20.11.1                         | The existing content describes a two-byte FIFO and error-before-data read order; installed package handling differs below.                                                             |

**Still required before physical GPIO diagnostics ship:** inspect DS40002061B electrical
characteristics and absolute-maximum tables, including normal versus RESET pin voltage limits,
VIL/VIH conditions, input leakage, pull-up range, VOL/VOH test conditions, per-pin current,
package/supply current and every grouped source/sink current footnote. Record the exact pages,
conditions and pin groups. Do not turn a typical output curve into a guaranteed constant
resistance, or an absolute maximum into a recommended operating current. No newly verified
numeric thresholds, pull-up resistance, output impedance or aggregate current limits are supplied
by this local audit. Harness values for these quantities must remain explicitly synthetic.

## Installed MCU implementation: observed behavior

Source owner and version are recorded in [avr8js package metadata](../node_modules/avr8js/package.json):
version **0.21.1**, MIT, upstream `wokwi/avr8js`. File/line references below identify the installed
build inspected here; these are dependency implementation facts rather than semiconductor claims.

| Integration surface          | Exact local reference                                                      | Finding                                                                                                                                                                                                                                                                       |
| ---------------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TX callback and status flags | `node_modules/avr8js/dist/esm/peripherals/usart.js:127–147`                | `onByteTransmit` fires on UDR write; TXC and UDRE are both scheduled one `cyclesPerChar` later. There is no TXEN guard on this hook. The adapter must check transmitter enable and provide its own electrical waveform.                                                       |
| Receiver injection           | `usart.js:172–190`                                                         | Disabled/busy receive returns `false`. Delayed delivery returns `true`; **successful immediate delivery returns `undefined`**. A falsy-result check would incorrectly report immediate success as failure.                                                                    |
| Receive storage              | `usart.js:119–125,172–190`                                                 | One `rxByte`; immediate delivery can overwrite an unread byte. No waveform sampling or verified hardware FIFO/error model exists at this seam.                                                                                                                                |
| Timing/configuration         | `usart.js:192–236`                                                         | Character duration uses `(UBRR+1) × (8 or 16) × symbols`; the baud getter floors the quotient. Sync mode, reserved formats and nine-bit data must be explicitly rejected unless separately implemented/validated.                                                             |
| CPU event scheduling         | `node_modules/avr8js/dist/esm/cpu/cpu.js:130–159,193–201`                  | One due clock event per `tick()`. Equal-time insertions are processed newest first in the measured probe. A coordinator needs explicit stable event order and must not assume that one tick drains the queue.                                                                 |
| Current board loop           | [Uno](../app/lib/sim/uno.ts), lines 199–203                                | Executes a whole instruction before calling `cpu.tick()`. Timing evidence must measure instruction-boundary delay and simultaneous events.                                                                                                                                    |
| Current serial ownership     | `app/lib/sim/uno.ts:152–156,287–296`                                       | TX goes straight to display text; monitor input goes straight to `writeByte()`. Circuit mode must own both paths to prove missing/wrong wires cannot be bypassed.                                                                                                             |
| GPIO drive/sense             | `node_modules/avr8js/dist/esm/peripherals/gpio.js:248–271,306–309,411–419` | `pinState` derives modes from DDR/PORT; no PUD/MCUCR implementation was found here. `setPin` updates input sensing, but PIN bits configured as outputs read `lastValue`, not loaded circuit voltage. Listeners include direction changes even when output value is unchanged. |
| ADC sampling                 | `node_modules/avr8js/dist/esm/peripherals/adc.js:88–111,130–144,209–210`   | Default sampling occurs when the ADCSRA write invokes `onADCRead`, then completion is scheduled after conversion clocks × prescaler. This is not the documented later sample-and-hold instant. Quantization floors and clamps to 0–1023.                                      |

Read-only probes of the installed package confirmed:

- At 16 MHz, UBRR 103, asynchronous normal-speed 8N1: TX callback at cycle 0,
  character duration 16,640 cycles, displayed baud getter 9,615, TXC/UDRE set at the end.
  The exact bit interval is 1,664 cycles, or approximately 9,615.3846 baud.
- Two immediate RX deliveries `0x11`, then `0x22`, before reading UDR returned `0x22`, with no
  overrun flag set. Both successful calls returned `undefined`.
- Writing UDR with TX disabled still called the transmit hook; disabled RX injection returned
  `false`.
- Two clock callbacks scheduled for the same cycle ran one per tick, in reverse insertion order.

These were direct package probes, not firmware-to-circuit integration tests. They identify what
that integration must compensate for or explicitly report as unsupported. The eventual tests
must include missing ground, open RX, reversed/contending drivers, frame mismatch, disabled
receivers, unread-byte overrun, timing at supported baud extremes, pause/resume and chunk-size
invariance. A midpoint UART decoder and reconstructed bit stream must be labeled accordingly;
they do not establish AVR oversampling, electrical transient behavior or arbitrary SoftwareSerial
support. Never send a decoded byte through the delayed injection path after already spending an
entire frame decoding it: that would count character time twice.

## Candidate physical components and synthetic solver scope

| Item                                                      | Evidence available                                                                                                                                                                                           | Remaining gate                                                                                                                                                                                                                                  |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Uno assembly                                              | Official committed CAD, schematic and pinout above                                                                                                                                                           | Reuse geometry/header identities; source the MCU's full electrical limits. Treat the board as already powered, as agreed in the plan.                                                                                                           |
| Breadboard                                                | Coordinating agent inspected [BusBoard BB400 product page](https://busboard.com/BB400): 400 tie points, comprising 300 IC-area points and four 25-point rails; 84 × 54.3 × 8.5 mm; lead diameter 0.4–0.7 mm. | Candidate only. Exact hole pitch, terminal grouping, rail breaks and drawing revision/hash are not yet verified. Use an unbranded generated representation; the manufacturer's trademark notice reserves its names for genuine boards.          |
| NPN transistor                                            | Coordinating agent inspected [Diotec 2N3904 page](https://diotec.com/en/product/2N3904.html), which links a datasheet and SPICE model.                                                                       | Page heading lists 200 mA while a technical field lists 600 mA; do not select either as a rating. Datasheet/model archive not downloaded. Pin order, geometry, tested switching parameters, model compatibility and redistribution remain open. |
| Resistor, LED, diode, pushbutton, potentiometer and wires | No new revisioned manufacturer documentation or physical variant selected in this phase.                                                                                                                     | Select explicit variants, record dimensions and terminal order, ratings/conditions, provenance, license and hashes before physical component release. A generic TO-92 or LED outline is not sufficient evidence.                                |
| UART instrument                                           | Purpose-built virtual device by project design.                                                                                                                                                              | Publish supported levels, direction, ground requirement, framing, baud/timing limits and error behavior after harness verification. It is not an RS-232 interface or a claimed model of a manufacturer's USB adapter.                           |

A constant-forward-threshold plus on-resistance diode/LED and a base diode plus beta-limited
collector-current/saturation-clamp NPN are **synthetic piecewise-linear definitions** suitable
for checking KCL, branch signs, state transitions, singularity detection and bounded convergence.
Their thresholds, resistance, beta and saturation voltage are not sourced physical values in this
audit. Analytical tests should independently derive `I = (Vs − Vf)/(R + Ron)` for a conducting
series diode and appropriate off/current-limited/saturated switch cases. Passing them validates
that declared model only. Neither constant beta nor a constant forward drop establishes accuracy
across a real device's temperature/current range. Do not advertise amplification, storage time,
reverse breakdown, capacitance, inductance or thermal behavior from these models.

## Solver/tool availability and decision boundary

Local `command -v` probes found `/usr/bin/cc` and `/usr/local/bin/node`; `ngspice`, `emcc`,
`clang` and `pdftotext` were absent from PATH. `tools/.cache/` was also absent. No tool or model
was installed. This establishes the available environment, not the impossibility of building
ngspice elsewhere.

The coordinating agent inspected the official [ngspice shared-library documentation](https://ngspice.sourceforge.io/shared.html)
and [developer licensing notes](https://ngspice.sourceforge.io/devel.html): native callbacks and
control APIs exist; licensing has exceptions that require a pinned-build review. Those pages do
not establish a supported browser build, its footprint or co-simulation performance. No native
or WebAssembly ngspice benchmark was performed here. Comparing a TypeScript benchmark against
an unmeasured ngspice alternative must be described as an architectural assessment, not a measured
performance victory.

An application-owned bounded solver is a reasonable **provisional engineering choice for the
synthetic feasibility harness**, subject to its measured correctness, resource limits and timing
results. A native compiler's presence does not remove approval requirements for obtaining source,
build tools or model archives. Physical model fidelity, hardware GPIO limits, manufacturer
variant selection and ngspice runtime/build/license clearance remain explicit gates; this source
audit alone does not close them.
