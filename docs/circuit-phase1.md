# Circuit workspace phase 1: feasibility proof

23 November 2026. Delivery: an isolated engineering harness and a local visual report.
The owner tests this phase and makes commits; **do not start phase 2 until the owner says so**.
No application routes, board-explorer behavior, production simulators or dependencies changed.

## Run and inspect

```sh
npm run check:circuit
npm run dev
```

Open <http://localhost:5173/generated/circuit-feasibility.html>. Alternatively, open
`public/generated/circuit-feasibility.html` directly in a browser after generating it. The report
is self-contained and makes no network requests. Its external source links are ordinary links
which the user can choose to open. Generated HTML/JSON live under the already ignored
`public/generated/`; commit the generator and tests, not machine-specific output.

The case buttons select recorded results from actual calculations. They do not rerun a simulation
in the page. To rerun the proof after changing code, execute `npm run check:circuit` again. The
command writes the report even if a verification fails, then exits nonzero on failed checks.

Visual test sequence:

1. **Voltage divider:** the midpoint is 2.5 V and the resistor current is 0.0025 A.
2. **LED with series resistor:** current is about 0.0029703 A for the stated synthetic parameters.
3. **Reversed LED:** zero current plus an explanation and a polarity/drive/return-path hint.
4. **LED exceeds test limit:** an overcurrent error with the configured limit and a correction hint.
5. **Floating input:** unknown measurements, not zero. **Supply short to ground:** source conflict.
6. **NPN switch off/on:** inspect the collector voltage and current. **Insufficient transistor
   base drive:** inspect the base-limited warning.
7. **UART wiring: working:** see the line waveform, receiver samples and received `0x55`.
   Select **wire**, **ground**, **baud**, **stop**, or **floating** to inspect explicit faults.
8. **Real Uno execution + pulse-driven LED + UART:** see the actual MCU integration checks.
   **Real Uno with UART wire removed** must deliver no serial byte.

An expected fault can have a passing verification check: the test passed because it detected and
explained that fault. The circuit's diagnostic still displays as a warning/error.

## Implemented proof and decision

`tools/circuit/solver.ts` solves small DC / quasi-static networks with a bounded Newton iteration,
piecewise-linear devices and scaled-pivot Gaussian elimination. It uses an all-conducting linear
guess to initialize junctions, then validates residuals and matrix rank against the actual models.
The initial guess is never reported as a solution. There is no artificial leakage path to force
floating nodes to zero. Invalid/underdetermined/non-convergent solves have null measurements.

**Decision:** use this bounded PWL approach as the starting kernel for the initial component set.
The independent reference cases demonstrate that it can resolve the specified mathematical
models and integrate with the existing CPU loop. It is small, testable, dependency-free, and exposes
the raw values needed for diagnostics. It is not a general-purpose SPICE replacement. The tools
implementation stays isolated until the later electrical-integration phase; do not import it into
the production app without that phase's broader topology and device validation.

Ngspice remains an option for broader analog/transient scope. Its official
[shared-library interface](https://ngspice.sourceforge.io/shared.html) supports native integration;
a browser port and this app's scheduling bridge are not established by that interface. The
[licence information](https://ngspice.sourceforge.io/devel.html) includes exceptions requiring
build-specific review. No native ngspice or Emscripten toolchain is installed in this environment.
The comparison is architectural, **not** a claim that a measured ngspice port is slower or larger.
Introducing that dependency/build is unnecessary for this proof and has not been approved.

## Explicit mathematical model specification

The following values are **synthetic test parameters**. They check the equations and integration,
not the accuracy of a particular LED, transistor or real GPIO. Physical part calibration must use
the sourced documents recorded in [the source audit](circuit-phase1-sources.md).

- Resistor, positive current from terminal `a` to `b`: `I = (Va - Vb) / R`.
- Diode/LED: `I = max(0, (Va - Vb - Vforward) / Ron)`. Reverse breakdown, leakage, temperature and
  capacitance are absent. The example LED has a 2 V threshold and 10 Ω conducting resistance.
- Forward-only NPN model: `Ib = max(0, (Vb - Ve - Vbe) / Rbe)` and
  `Ic = min(beta * Ib, max(0, (Vc - Ve - Vcesat) / Ron))`. Both currents return to the emitter.
  The example uses beta 100, Vbe 0.7 V, Vcesat 0.2 V, Rbe 10 Ω and Ron 10 Ω. Reverse operation is
  diagnosed. Base-limited operation is reported. This does not validate analog amplification,
  transistor storage time, reverse breakdown or the characteristics of Diotec's 2N3904.
- A closed button is represented by a 1 Ω branch; an open button removes it. A potentiometer's
  wiper is represented by a resistor divider. Contact bounce and wiper transients are absent.
- Fixed source nodes prescribe voltages. Equal incompatible source nodes are a conflict, including
  a nonzero source assigned to ground. Supply droop and actual GPIO output impedance are not modeled
  by these fixed test sources. A resistor can explicitly represent a test drive impedance.
- UART test leads are 1 Ω with a high-impedance receiver. The proof profile maps ≤1 V to low and
  ≥4 V to high; intermediate/unknown values are indeterminate. These are synthetic conservative
  test thresholds, not newly verified ATmega VIH/VIL specifications.
- The example LED's 20 mA fault threshold is a fixture parameter. It is not a verified LED rating.
  Every physical device and GPIO limit requires its own justified source and conditions.

## Numerical and timing envelope

| Quantity                  | Bound or acceptance criterion                                                                                                                           |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Circuit size              | At most 32 nodes including ground, 64 devices, 32 source entries.                                                                                       |
| Input parameters          | Finite source values in ±12 V; positive R/gain parameters 1..10,000,000; junction drops >0..5 V.                                                        |
| Numerical work            | At most 80 iterations, at most 21 step halvings per iteration, bounded 32-node dense matrices.                                                          |
| Convergence               | Maximum node KCL residual ≤1e-9 A and maximum proposed voltage correction ≤1e-7 V.                                                                      |
| Reference comparison      | Typically ≤1e-6 absolute V or A; additional resistor-ratio/current tests use stricter checks. These are numerical, not physical-accuracy tolerances.    |
| UART formats              | Asynchronous 8 data bits, no parity, one stop bit only; unsupported MCU framing is rejected.                                                            |
| UART pure-line validation | All 256 byte values at 9600, 19200, 38400, 57600 and 115200 baud; up to 2 cycles of synthetic edge jitter at 115200.                                    |
| Real MCU integration      | 16 MHz, UBRR 103, normal-speed 8N1, nominal terminal rate 9600; 36,000 CPU cycles.                                                                      |
| Service timing            | Events are drained in stable order after each instruction; ≤3-cycle delay checked for the specific proof program. No general sub-instruction guarantee. |

The implementation accepts other rates within 9600..120000 for exploration, but only the named
rates above have exhaustive byte validation. A 2.5% bit-period difference triggers a profile warning;
this is not a universal UART tolerance rule. Decoding still samples the line rather than comparing
baud settings for equality or forwarding a known byte.

## MCU and UART integration findings

`tools/circuit/uno-proof.ts` runs real AVR instruction words through the existing `Uno.step()`.
The small program repeatedly sends `U` and toggles PB5 while polling USART readiness. Every PB5
transition solves the synthetic LED load. Its direct serial callback is replaced only in the
isolated proof. TX bytes generate line frames; each symbol is routed through the solved test lead
and reconstructed from receiver samples. A sampled incoming `K` is delivered to the real USART
register without adding a second character delay. The test program does not implement an echo or
consume RX through firmware; the harness reads the receive register to verify delivery.

These are finite, precomputed 8N1 frames on a fixed topology, scheduled for delivery at simulated
times. This proof does not yet implement continuous-stream start-bit synchronization, line changes
during a frame, UART pin multiplexing, oversampling/majority vote, or a full RX FIFO/error-register
model. Those remain work for the wired-terminal phase. Do not label its reconstructed TX plot as
the original avr8js TX pin waveform: that package does not generate one.

The adapter checks transmitter enable (the package callback alone does not), rejects unsupported
framing, and prevents unread receive data from being overwritten. It reports disabled/busy/unread
RX conditions; it does not synthesize firmware-visible FE/DOR/UPE flags. One-cycle versus 1000-cycle
host chunks produce identical serial samples, pulse counts and final CPU cycles. No page-frame
sampling, display edge cap or wall-clock interval controls circuit results.

## Measured outcome and limits of the evidence

The report currently contains 32 cases and 73 checks. The broader unit suite adds sweeps of resistor
ratios, junction chains, component-order invariance, invalid values, highest-rate edge jitter,
disabled USARTs, unsupported framing, and unread-byte preservation.

An observed local combined run took about 107 ms host time to execute 2.25 ms simulated time,
including 8,998 GPIO transitions and 9,042 circuit solves. This deliberately fast software pulse
loop demonstrates integration and bounded work, **not real-time speed**. The report regenerates
machine-dependent timing on each run. Its 5 s smoke-test budget only catches gross regressions;
it is not a release performance target. Browser report rendering is tested; these numerical
benchmarks execute under Node. Worker/browser throughput and slower hardware still need measurement
before selecting a production event-rate budget.

The source audit distinguishes verified committed Arduino files from manufacturer candidates and
uncached datasheets. BB400 and 2N3904 are candidate references, not shipped assets. No physical part
model, breadboard geometry, package download or licence clearance was silently introduced. Source
gates must close before the corresponding physical-model or learner-content phase ships.

## Verification and next handoff

- `npm run check:circuit`: regenerates the standalone report/JSON and checks every reference case.
- `npm test -- --maxWorkers=2 tests/unit/circuit-proof.test.ts`: numerical/UART regressions.
- `npm run test:e2e -- tests/e2e/circuit-proof.spec.ts --workers=1`: report navigation, values,
  explained faults, waveform, narrow viewport, no page errors or automatic external requests.
- Standard lint, type checks, unit tests, content validation and build still apply.

After the owner tests and commits this phase, phase 2 can introduce the versioned project schema,
terminal/net identity, breadboard connectivity, undo/redo and persistence. Phase 2 is not started here.
