# Changelog

## 2.0.0 (release 2: the logic lab)

Write Verilog in the browser, see the circuit Yosys makes from it, and rebuild three blocks of the
ATmega328P yourself, compared tick by tick with the real blocks running on the simulated chip.

- **Logic lab core** (phase 8): an editor with Verilog highlighting; Yosys 0.70 in a Web Worker;
  the circuit drawn by DigitalJS, with switches, number boxes, a clock (step, or 1 to 10 Hz) and
  waveforms. Five starter modules (gates, multiplexer, 4-bit adder, counter, traffic light) and
  your own module, all saved in the browser. Plain-English messages for common mistakes, with the
  line marked and Yosys's own words.
- **Build-the-peripheral lessons** (phase 9): Timer0's counter (against TCNT0 and TOV0 in Blink),
  Timer0's fast PWM output (against pin 6 in Fade), and the SPI shift register (against the SPI
  block sending "Hi"). Each has cited steps, hints, a solution, and Compare: the lab records a
  window of the real block in avr8js and clocks your module through the same ticks, showing both
  waveforms with every difference marked. A new SPI send demo on the board.
- **Links between the labs:** chip-explorer blocks link to their lessons and starters, lessons to
  their block and demo; the Tours page lists the lessons.
- **Licences page** listing the content sources and every package in the app, with its licence.
- **Quality:** every lesson's solution is tested to match the real block and every skeleton not
  to; automated WCAG 2.1 A/AA checks on the logic lab and lessons; logic pages within 650 KB
  (Yosys, about 16 MB, loads once in the background).

Explanations cite the ATmega328P datasheet, the Yosys manual 0.70 and Arduino's AVR core 1.8.8.
Ask is still paused, to come after the remaining phases.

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
