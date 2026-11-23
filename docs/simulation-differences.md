# Where the simulation differs from the real boards

The simulated boards run the real compiled programs, instruction by instruction, but some parts
of the real hardware are left out, approximated or built differently. This file lists every known
difference and why it exists, so a learner's question ("my real board does X") can be answered
and nothing is silently assumed. Add to it whenever something is left out or approximated.

Each entry says what differs, what a learner could notice, and where it comes from.

## Circuit workspace feasibility harness (engineering tool only)

The separate `#/circuits` page added in phase 2 and extended with 3D assembly in phase 3 is a
**connection-plan editor**, not a simulation.
It compiles fixed copper/contact connectivity but does not solve voltages/currents, run its saved
program or transmit UART bytes. The page says this explicitly. Its diagnostics cover structural
edits, imports and browser storage; an absence of these errors is not an electrical assessment.
The existing board explorers and their direct serial monitors are unchanged.

The editor's virtual breadboard v1 has 30 rows split into A–E and F–J contacts, plus four separate
continuous rails of 25 holes each. It is a software definition, not manufacturer-supplied geometry
or a claim about all breadboards. The generated 3D representation uses 2.54 mm hole pitch and a
7.62 mm E–F gap. New whole-part snapping checks every lead against an explicit software-defined
formed footprint and rejects missing/occupied holes atomically. Legacy individual bindings remain
available; incomplete or misaligned bindings show persistent warnings and dashed visual guides.
These checks do not certify fit for arbitrary real parts. Body collisions, wire tension and lead
flex physics are not modeled. Moving a breadboard carries its parts; wire ends follow terminals,
while bend coordinates remain fixed in world space. Pushbutton contacts 1–2 and 3–4 are the fixed duplicate
contact pairs in this virtual definition; actuated conduction is not simulated. Generated component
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
