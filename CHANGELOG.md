# Changelog

## Unreleased

- Microcontroller lab layout: the board fills the page. Parts open in a drawer from a Parts button at the board's top left,
  the right panel appears only when it has something to show, tours moved from the header into
  the lab (Tours button), and the code panel under the board can be made taller by dragging; when
  hidden it is only a Code button at the board's bottom right.
  Shortcuts P, T and `.
- The Uno's Code tab is always editable. Changes run only once saved (Save and run, or Ctrl/⌘+S),
  which compiles them in the browser and keeps them as My sketch; the running line, breakpoints
  and Step line now work inside the editor. Speed is a single dropdown in the run bar.
- Closing a part's card returns the 3D camera to the view from before the part was picked.
- In the microcontroller lab, Sources lists fold behind a "Sources" button so cards stay short.
- Fixed: picking a sketch or starting a tour while a sketch runs now takes effect at once; a tour
  can no longer be hidden while it keeps the code read-only; parts and the tour list open beside
  a running tour; reloading or linking into a later tour step catches up instead of getting stuck;
  Back leaves a tour; the sketch picker shows My sketch while it is open; switching boards during
  a tour asks first.

- Circuit workspace Phase 5: grounded-emitter NPN switching, base/collector/emitter currents,
  operating-point readings, wiring/overload explanations and two runnable switching examples.

- Circuit workspace Phase 4: basic electrical models coupled to Uno GPIO/PWM/ADC, live buttons
  and potentiometers, current/voltage inspection, LED glow, diagnostic history and runnable examples.

## 3.0.0 (release 3: compile, a second board, an FPGA)

Compile your own sketches in the browser, explore a second board, and put your logic-lab modules
on a real FPGA's fabric. Everything works offline after one visit, and the app can be installed.

- **Compile in the browser** (phase 10): edit a demo or write your own sketch in the Code tab,
  then Compile and run. It is compiled on your computer by the same avr-gcc 7.3.0 the demos are
  built with (GCC and GNU Binutils built to WebAssembly from the official sources and Arduino's
  patches), with the same flags, so every demo compiled in the browser is byte for byte the
  committed program. GCC's own messages with the lines marked; your sketch steps line by line
  like the demos, keeps the parts of the demo it started from, and can be downloaded as a .hex.
  SPI, Wire, EEPROM and SoftwareSerial can be included. My sketch is kept in the browser. The
  compiler (about 18 MB) loads on the first compile.
- **The Raspberry Pi Pico** (phase 11a): a second board in the microcontroller lab, drawn from
  Raspberry Pi's own 3D model, with cards for its parts and all 43 pins. The RP2040 in the chip
  explorer: 17 blocks, the registers the demos use, and its 56 pins. Five demos (Blink, Fade, Hello,
  Temperature, PIO blink) run on a simulated RP2040 (rp2040js) with Raspberry Pi's boot ROM, line
  by line, with the blocks lighting up. A "Blink to PIO" tour. What the simulation leaves out is
  listed in `docs/simulation-differences.md`.
- **On an FPGA** (phase 11b): a new tab in the logic lab places and routes the built module on an
  iCE40 HX1K (TQ144, as on Lattice's iCEstick) with Yosys and nextpnr, and draws it on the chip's
  fabric with nextpnr-viewer: the logic cells and I/O it uses, its maximum clock speed, and the
  package pin of every port. nextpnr and the HX1K's chip database (about 12 MB) load on first use.
- **Installable:** a web app manifest and icons, so browsers offer to install it.
- **Works offline** after one visit, including the compiler once it has been used.
- **Licences page** lists the compiler's parts with their licences and where their source is.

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
