---
id: resistor-arrays-1k
board: arduino-uno
name: 1 kΩ resistor arrays
refdes:
  - RN2
  - RN4
category: passive
summary: Eight 1 kΩ resistors in two packages, for the LEDs and the serial lines.
value: 4 × 1 kΩ
status: draft
citations:
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: RN2, RN4
    quote: 1K
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: RN4
    quote: M8TXD
---

RN2 and RN4 each hold four 1 kΩ resistors [1]. RN2 sets the current for the L, TX and RX LEDs and ties the DTR line to ground. RN4 feeds the ON LED with two of its resistors.

RN4's other two sit in the serial lines between the ATmega328P's D0 and D1 and the ATmega16U2 [2]. If a shield also drives D0 or D1, the resistor limits the current between the two drivers.
