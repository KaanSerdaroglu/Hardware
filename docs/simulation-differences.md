# Where the simulation differs from the real boards

The simulated boards run the real compiled programs, instruction by instruction, but some parts
of the real hardware are left out, approximated or built differently. This file lists every known
difference and why it exists, so a learner's question ("my real board does X") can be answered
and nothing is silently assumed. Add to it whenever something is left out or approximated.

Each entry says what differs, what a learner could notice, and where it comes from.

## Circuit workspace (Phases 4–7)

`#/circuits` now runs the bounded quasi-static electrical models described in
[the Phase 4 delivery](circuit-phase4.md). It supports resistors, ideal-track potentiometers,
1 Ω pressed switches, PWL LEDs/diodes, already-powered Uno supply rails, nominal GPIO drive and
pull-ups, single A0–A5 ADC conversions, grounded-emitter NPN switching and a wired virtual UART
terminal. These are teaching approximations, not manufacturer SPICE models. No capacitive/inductive
behavior, heating, destruction, reverse breakdown or power selection is simulated. The existing
explorers retain their previous behavior and direct Serial monitors.

- Wired UART ([Phase 6](circuit-phase6.md)): the terminal is a virtual 5 V logic-level instrument
  (100 Ω TX, high-impedance RX, fixed 8N1), not RS-232 or USB. USART0 supports asynchronous 5–8
  data bits, parity and 1/2 stop bits at normal/double speed; 9-bit, synchronous, master-SPI and
  multi-processor modes stop. Frames start at the UDR0 write instead of the next baud tick; the
  receiver starts on the solved edge rather than a 1/16-bit sampling clock; events land on
  instruction boundaries. UDRE0 stays clear for the whole frame (avr8js timing), so back-to-back
  transmission waits for each frame rather than using the real write buffer early. DOR0 reads as 1
  from an overrun until the next UDR0 read, a simplification of its FIFO position. Changing the
  baud or format during a frame does not affect that frame. The PD1 waveform is generated from the
  byte and frame settings.
- The Uno's USB-serial chip (ATmega16U2) is modeled only as a powered, idle TXD holding D0 high
  through RN4 (1 kΩ, official schematic); its RXD on D1 draws no current. There is no USB host or
  data, and the 16U2's own output resistance is omitted. A floating D0 therefore reads high, and D0
  driven low sinks 5 mA through RN4. The circuit workspace has no direct Serial monitor.

- NPN behavior is an authored conservative switch profile, not an imported manufacturer model:
  IB = max(0, (VBE − 0.65)/50), IC = min(10 IB, max(0, (VCE − 0.1)/2)), IE = IB + IC (A/V/Ω).
  Its 10:1 drive budget references the saturation-test ratios, not physical active-region gain.
  The two reference cases stay within the cited VBE/VCE bounds in
  [onsemi 2N3904/D rev. 3, p. 2](https://www.onsemi.com/pdf/datasheet/2n3904-d.pdf#page=2);
  those datasheet tests are pulsed (≤300 µs, ≤2% duty), not continuous-operation guarantees.
  App limits are 0–5 V forward operation, 5 mA base, 50 mA collector and virtual 100 mW power.
  Emitter must be directly grounded; emitter followers, emitter resistors, reverse operation,
  diode-connected configurations and analog amplification are outside this validated profile.
  Weak base drive warns and labels the readings as limited-drive switching estimates. Leakage,
  storage time, capacitance, temperature and breakdown are absent. An undriven base or an off
  collector connected only through an ideal diode may be underdetermined and stops with Unknown
  readings and a correction hint. The examples use visible base pull-down and collector resistors;
  the solver never adds hidden leakage. See [Phase 5](circuit-phase5.md).
- GPIO thresholds use guaranteed 5 V logic regions. Intermediate/floating inputs remain unknown;
  ADC may sample valid intermediate voltages. Unknown reads stop before guessing a consumed bit.
  Immediate bit masks and ordinary ISR saves/restores preserve validity; other uncertain data flow
  stops explicitly. PIN synchronizer delays are not modeled. Digital input-disable bits are honored
  for PIN reads; asynchronous input and peripheral modeling still follows avr8js's implementation.
- ADC samples at 13.5/1.5 ADC clocks and completes at 25/13. Start follows the initiating instruction,
  without independently phased prescaler alignment. Events occur on instruction boundaries. Input
  voltage is validated before quantization; no impedance/noise/reference-settling model is provided.
  Only single conversions at prescaler 128 with AVCC/internal 1.1 V are supported. Other requested
  ADC modes stop visibly. Channel and reference are captured at conversion start.
- Enabled SPI/I²C, unsupported USART modes, comparator coupling, capture interrupts, changed CPU
  prescaler and sleep are rejected when detected. This is a bounded peripheral profile, not validation of arbitrary AVR
  programs. Other inherited avr8js limitations remain; not every possible unsupported operation is
  detected. Passing the supported checks is not a claim of hardware equivalence.
- Circuit propagation has a 32-round bound per timestamp. Numerical limits are 32 nodes/64 branches,
  80 nonlinear iterations, 1e-9 A residual and 1e-7 V Newton step. Fractional pot sections below
  1 µΩ are rejected; exact endpoints are ideal ties. Unresolved islands retain unknown readings.
  GPIO/ADC rail comparisons allow 1e-8 V numerical roundoff only, before normalization.
- Guided lessons (Phase 7) check declared goals against the same simulation; a met goal means the
  model's values matched the exercise, not that real parts would. Circuit simulation is not
  real-time: on the development container the worker reached 0.55–0.74× real time at a 4× target,
  so serial text and PWM fades appear slower than on a board. Simulated timing is unaffected.
- LED glow averages current over simulated time. The trace retains 512 display edges, reports
  omissions, and never feeds a truncated display stream back into the circuit. The host-time work
  budget can slow execution below the selected speed; bounded time steps show actual progress.
- Diagnostics retain active issues and 100 resolved occurrences for this page session. Save/export
  stores the circuit and program, not diagnostic/processor snapshots. Restore starts paused; Reset
  clears processor state and buttons. Wiper positions persist. Ordinary rewiring preserves the
  paused CPU and requires an explicit Run; changing the program starts a new CPU.

The editor's virtual breadboard v1 has 30 rows split into A–E and F–J contacts, plus four separate
continuous rails of 25 holes each. It is a software definition, not manufacturer-supplied geometry
or a claim about all breadboards. The generated 3D representation uses 2.54 mm hole pitch and a
7.62 mm E–F gap. New whole-part snapping checks every lead against an explicit software-defined
formed footprint and rejects missing/occupied holes atomically. Legacy individual bindings remain
available; incomplete or misaligned bindings show persistent warnings and dashed visual guides.
These checks do not certify fit for arbitrary real parts. Body collisions, wire tension and lead
flex physics are not modeled. Moving a breadboard carries its parts; wire ends follow terminals,
while bend coordinates remain fixed in world space. Pushbutton contacts 1–2 and 3–4 are the fixed duplicate
contact pairs in this virtual definition; Phase 4 adds nominal 1 Ω actuated conduction. Generated component
outlines and reference-page citations are documented in [phase 3](circuit-phase3.md). They are not
manufacturer-supplied models, and they do not establish electrical ratings or model calibration.
Any different contact layout must use a new definition version instead of changing saved v1
projects silently.

`npm run check:circuit` exercises synthetic piecewise-linear resistor/diode/NPN models and a
sampled 8N1 UART adapter in isolation. These models are not integrated into the learner's board
explorer. They omit reactive effects, real transistor dynamics, calibrated component tolerances,
full GPIO electrical behavior and hardware UART oversampling/FIFO/error flags. Unknown or failed
solves are reported as invalid rather than converted to zero. The report labels its assumptions;
the full equations, verification scope and timing limits are in
[`circuit-phase1.md`](circuit-phase1.md). Do not interpret this proof as completed circuit simulation.

## Raspberry Pi Pico (RP2040, simulated with rp2040js)

### The boot ROM has no floating-point routines

- **What:** the RP2040's boot ROM (built from Raspberry Pi's `pico-bootrom-rp2040`, tag `b2`)
  is built **without** `bootrom/mufplib.S` and `bootrom/mufplib-double.S`, the ROM's
  hand-written `float` and `double` routines (add, subtract, multiply, divide, square root, sin,
  cos, tan, exp, log, conversions). Their entries in the ROM's float tables are left empty.
- **Why:** those two files are licensed only for use on an RP2040 device (or separately under
  GPLv2 from their author), so they can't be shipped to run in a simulator. The rest of the ROM
  is BSD-3-Clause. Decided by the owner on 22 Nov 2026.
- **Effect on the demos:** none. They are built with pico-sdk's compiler floating point
  (`PICO_DEFAULT_FLOAT_IMPL=compiler`, `PICO_DEFAULT_DOUBLE_IMPL=compiler`), so the same binary
  never calls the ROM's float code on a real Pico either. Basic arithmetic and square root give
  identical results (both libraries round as IEEE 754 requires); sin, cos, exp and log come
  from newlib and may differ in the last bit from the ROM's. Float maths takes roughly 1.5 to 2
  times the cycles it would with the ROM routines, and the programs are a few KB larger.
- **Effect on other programs:** a `.uf2` or `.hex` built elsewhere with pico-sdk's defaults calls
  the ROM's float routines whenever it uses `float` or `double`. In the simulator that call
  stops the chip with a message saying the program uses ROM floating point, which this
  simulation leaves out. Programs without floats are unaffected. The stock MicroPython firmware
  is such a program.

### The boot ROM is rebuilt with a newer compiler

- **What:** the chip's ROM was built with GCC 9.3.1 (Debug); ours is built from the same source
  with Arm GNU Toolchain 15.2. Routines sit at different addresses and some take slightly
  different numbers of cycles. Its version string (git revision) differs too, as the ROM's own
  README notes for any rebuild.
- **Effect:** none on behaviour: programs find ROM routines through the ROM's lookup tables.
  Timing of ROM calls (memcpy, memset, bit operations, flash routines) may differ by a few cycles
  from a real Pico.

### The boot ROM's start-up is skipped

- **What:** the simulated RP2040 starts at boot stage 2 in flash (address 0x10000000), as
  rp2040js's own runner does. The ROM's start-up sequence (checking the BOOTSEL button, probing
  and configuring the flash chip over QSPI, falling back to USB boot) does not run.
- **Why:** rp2040js does not emulate the QSPI flash interface the ROM talks to; flash reads just
  return the program's bytes.
- **Effect:** the program starts at once instead of after the ROM's few milliseconds of start-up,
  and holding BOOTSEL does nothing. The ROM's routines (memcpy, bit operations, …) still work.

### PIO runs on the simulator's clock

- **What:** rp2040js steps the PIO state machines on its own timer, as fast as the computer allows,
  and ignores their clock dividers. The app steps them itself instead: once per divided PIO clock
  cycle of simulated time, holding a machine for an instruction's delay cycles.
- **Effect:** PIO programs keep their real timing relative to the processors. Side-set, wait
  conditions and the other details are as rp2040js implements them.

### The temperature sensor reads what the simulator sets

- **What:** the ADC's input 4 reads a voltage the simulator sets: 0.706 V, 27 °C, unless changed.
  The chip's real temperature, and the sensor's spread from chip to chip, don't exist here.

### The Pico can run slower than real time

- **What:** a 125 MHz RP2040 that isn't asleep is faster than JavaScript can simulate. Each frame
  the simulator runs as much as it can in a fixed slice of time and then shows the frame, so busy
  programs (Hello, waiting for a character) run slower than on a real Pico. The time shown is
  always the chip's simulated time.

### No USB, no interrupt events

- **What:** the RP2040's USB controller is present in rp2040js but nothing is connected to it;
  the serial monitor is wired to UART0 (GPIO0/1). The Pico's interrupts are not traced, so its
  lab has no Events tab and no "pause on".

### The 3D board shows the larger parts only

- **What:** Raspberry Pi's STEP model includes the board and its larger parts; the small resistors
  and capacitors are not in it, so they are not drawn or listed.

## Arduino Uno (ATmega328P, simulated with avr8js)

### SPI's SCK and MOSI pins don't move

- **What:** avr8js times an SPI transfer and reports the byte, but doesn't drive the SCK and
  MOSI pins (PB5, PB3) while it shifts the byte out.
- **Effect:** the logic analyser and the board show no clock or data on pins 13 and 11 during
  a transfer. The SPI lesson draws the waveform from the byte and the SPI settings instead, and
  says so. A real Uno's pins do toggle (datasheet Figure 19-3).

## Logic lab: the FPGA view (nextpnr, iCE40 HX1K)

### A bare chip, with pins chosen by nextpnr

- **What:** the FPGA view places a module on an iCE40 HX1K in the TQ144 package, the chip on
  Lattice's iCEstick, but not on the iCEstick board: there is no constraints file, so nextpnr
  picks free pins itself. On a real iCEstick the LEDs, the clock and the header are on fixed pins,
  so the same module would need a constraints file to drive them.
- **Effect:** the pin table shows where nextpnr put each port; a real build for a board would
  usually put them elsewhere. Placement, routing and the reported maximum clock speed are
  nextpnr's own results for the chip.
- **What runs:** only placement and routing. Nothing simulates the configured FPGA; the logic lab's
  circuit simulation (DigitalJS) is the same module before it is mapped to the FPGA.
