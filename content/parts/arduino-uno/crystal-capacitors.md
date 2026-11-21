---
id: crystal-capacitors
board: arduino-uno
name: 22 pF crystal capacitors
refdes:
  - C9
  - C11
category: clock
summary: The pair of small capacitors the 16 MHz crystal Y1 needs to oscillate.
value: 22 pF
status: draft
citations:
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: C9, C11
    quote: 22p 22p
  - doc: atmega328p
    page: 38
    section: 9.3 Low Power Crystal Oscillator
    quote: C1 and C2 should always be equal for both crystals and resonators
---

C9 and C11 connect each side of the crystal Y1 to ground [1]. They are part of the oscillator: with the chip's amplifier and the crystal, they form the loop that rings at 16 MHz.

The two capacitors are always the same value, and the best value depends on the crystal and on the stray capacitance of the board [2].
