---
id: resistor-array-22r
board: arduino-uno
name: 22 Ω resistor array
refdes:
  - RN3
category: passive
summary: Two 22 Ω resistors in series with the USB data lines.
value: 4 × 22 Ω
status: draft
citations:
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: RN3
    quote: 22R
---

RN3 puts a 22 Ω resistor in series with each USB data line, D+ and D−, between the connector and the ATmega16U2. Two of its four resistors are used [1].

Small series resistors like these damp reflections on fast signal lines, keeping the USB edges clean [1].
