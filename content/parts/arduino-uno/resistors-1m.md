---
id: resistors-1m
board: arduino-uno
name: 1 MΩ resistors
refdes:
  - R1
  - R2
category: passive
summary: One across each clock source, to help the oscillators start.
value: 1 MΩ
status: draft
citations:
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: R1, R2
    quote: 1M
---

R1 sits across the crystal Y1 of the ATmega16U2, and R2 across the resonator Y2 of the ATmega328P [1].

Each one gives the oscillator's inverting amplifier a gentle feedback path. That holds it in its active range so it starts oscillating reliably [1].
