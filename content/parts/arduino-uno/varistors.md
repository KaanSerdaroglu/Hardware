---
id: varistors
board: arduino-uno
name: Varistors
refdes:
  - Z1
  - Z2
category: protection
summary: Protect the USB data lines from static discharge.
mpn: CG0603MLC-05E
status: draft
citations:
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: Z1, Z2
    quote: CG0603MLC-05E
---

Z1 and Z2 connect the USB data lines, D+ and D−, to the connector's metal shell [1].

At normal signal voltages they barely conduct. A static spark on the connector pushes the voltage far higher, they conduct, and the spark goes to the shell instead of into the ATmega16U2 [1].
