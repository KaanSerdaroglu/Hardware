---
id: diodes-d2-d3
board: arduino-uno
name: Diodes D2 and D3
refdes:
  - D2
  - D3
category: other
summary: Keep each chip's reset line from rising above 5 V.
status: draft
citations:
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: D2, D3
    quote: CD1206-S01575
---

D2 and D3 connect a reset line to 5 V: D2 for the ATmega328P, D3 for the ATmega16U2 [1].

If something pushes a reset line above 5 V, the diode conducts and clamps it. For the ATmega328P this can happen when the auto-reset capacitor C5 releases its charge [1].
