# Changelog

## Unreleased (release 2: the logic lab)

- **Logic lab core** (phase 8): write Verilog in an editor, build it with Yosys running in the
  browser, and try the circuit DigitalJS draws from it, with switches, number boxes, a clock and
  waveforms. Five starter modules (gates, multiplexer, adder, counter, traffic light) and your own
  module; plain-English messages for common mistakes, with the line marked and Yosys's own words.
  Explanations cite the Yosys manual 0.70 and the ATmega328P datasheet.
- **Licences page** listing the content sources and every package in the app, with its licence.

## 1.0.0 (release 1: the microcontroller lab)

The complete microcontroller lab: a 3D Arduino Uno, the ATmega328P inside it, and real code
running on a simulated chip, explained line by line in four guided tours. Every explanation cites a
datasheet page, Arduino's schematic, or Arduino's core source at the pinned version.

- **Board explorer** (phases 1 and 2): a 3D Uno built from Arduino's CAD files; every part and
  header pin is clickable, with a written, cited card. Citations open the datasheet at the page.
- **Chip explorer** (phase 4): the ATmega328P's 18 blocks on a block diagram or a DIP-28 pinout;
  73 registers with every bit, reset values and settings tables; Basics and In depth reading
  levels; chip pins traced to the board's headers.
- **Simulation** (phase 5): avr8js in a Web Worker; five demos (Blink, Fade, AnalogRead, Serial,
  Button) compiled with the pinned Arduino toolchain; LEDs, pin levels, a parts tray, a serial
  monitor, and your own `.hex` files.
- **Live tracer** (phase 6): blocks light up as the chip works, live register values, an Events
  tab with "pause on", and a logic analyser.
- **Guided tours** (phase 7): Blink, Fade, Read a sensor and Hello Serial, each walking through
  setup() and one turn of loop(), a line at a time; line-by-line stepping with breakpoints and a
  "what this line did" report; a tours page, a first-visit welcome, and a switch to turn tour
  suggestions off.
- **Quality**: keyboard and screen-reader pass; loading budget (home 250 KB, chip explorer
  300 KB, board 650 KB); every demo's behaviour and every tour checked by tests.

Not in this release: Ask (search and answers over the datasheets) is paused and comes after the
remaining phases; the logic lab (release 2).
