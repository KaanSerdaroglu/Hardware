---
id: crystal
board: arduino-uno
name: 16 MHz crystal
refdes:
  - Y1
category: clock
summary: The quartz crystal that sets the clock of the ATmega16U2, the USB chip.
value: 16 MHz
status: draft
citations:
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: Y1
    quote: 16MHz
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: Y1, U3
    quote: XT1
  - doc: atmega328p
    page: 38
    section: 9.3 Low Power Crystal Oscillator
    quote: XTAL1 and XTAL2 are input and output, respectively, of an inverting amplifier
---

Y1 is a 16 MHz quartz crystal [1]. It clocks the ATmega16U2, the USB chip, not the ATmega328P, which has its own resonator, Y2.

It sits between the 16U2's XTAL1 and XTAL2 pins, with a 22 pF capacitor from each side to ground (C9 and C11) and a 1 MΩ resistor (R1) across it [2].

AVR chips make their clock with an inverting amplifier between XTAL1 and XTAL2. A crystal across those pins only lets the circuit oscillate at its own frequency [3].
