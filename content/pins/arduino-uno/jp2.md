---
id: jp2
board: arduino-uno
name: Spare ATmega16U2 pins
pins:
  - JP2.1
  - JP2.2
  - JP2.3
  - JP2.4
summary: Four unused pins of the USB chip.
status: draft
citations:
  - doc: arduino-uno-rev3-pinout
    page: 5
    section: Solder jumpers and JP2
    quote: ATMEGA16U2 PB4 PB6 PB5 PB7
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: JP2
    quote: 2x2 M - NM
---

These are the ATmega16U2's pins PB4, PB6, PB5 and PB7 [1].

The standard USB firmware does not use them, and the schematic marks the header NM, not mounted [2].
