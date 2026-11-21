---
id: ioref
board: arduino-uno
name: IOREF
pins:
  - POWER.2
summary: Tells a shield the voltage of the board's I/O pins.
status: draft
citations:
  - doc: arduino-uno-rev3-pinout
    page: 1
    section: Pinout
    quote: IOREF
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: POWER
    quote: +5V
---

IOREF tells a shield what voltage the board's I/O pins use [1].

On the Uno it is wired straight to the 5 V rail, because the ATmega328P runs from 5 V [2]. A shield that works with both 5 V and 3.3 V boards can read it and adapt.
