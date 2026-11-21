---
id: gnd
board: arduino-uno
name: Ground
pins:
  - IOH.7
  - POWER.6
  - POWER.7
  - ICSP.6
  - ICSP1.6
summary: Ground, the 0 V reference for every voltage on the board.
status: draft
citations:
  - doc: atmega328p
    page: 13
    section: 1.1 Pin Descriptions
    quote: GND Ground
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: IOH, POWER, ICSP, ICSP1
    quote: GND
---

GND is ground, the 0 V point that every other voltage on the board is measured from [1].

All GND pins are the same copper, joined to the ground of the USB connector and the DC jack [2]. Connect your circuit's ground to one of them, or the board and your circuit have no shared reference.
