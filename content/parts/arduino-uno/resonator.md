---
id: resonator
board: arduino-uno
name: 16 MHz ceramic resonator
refdes:
  - Y2
category: clock
summary: Sets the 16 MHz clock of the ATmega328P, so your sketch runs at 16 million cycles a second.
mpn: CSTCE16M0V53-R0
status: draft
citations:
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: Y2
    quote: CSTCE16M0V53-R0 16MHZ
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: Y2, ZU4
    quote: XTAL1
  - doc: atmega328p
    page: 38
    section: 9.3 Low Power Crystal Oscillator
    quote: Either a quartz crystal or a ceramic resonator may be used
---

Y2 is a 16 MHz ceramic resonator that clocks the ATmega328P [1]. Every instruction your sketch runs is timed by it.

It connects to the chip's XTAL1 and XTAL2 pins, with a 1 MΩ resistor (R2) across them. Unlike the crystal Y1 it has a third pin, connected to ground [2].

The chip's oscillator accepts either a quartz crystal or a ceramic resonator [3]. Inside, XTAL1 and XTAL2 are the input and output of an inverting amplifier, and the resonator decides the frequency it settles on.
