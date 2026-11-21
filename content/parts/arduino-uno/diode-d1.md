---
id: diode-d1
board: arduino-uno
name: Diode D1
refdes:
  - D1
category: protection
summary: Protects the board if a power supply is plugged in the wrong way round.
status: draft
citations:
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: D1
    quote: M7
---

D1 sits between the DC jack and the VIN rail [1]. A diode passes current in one direction only, so a supply plugged in with reversed polarity is blocked instead of reaching the regulator.

The cost is a small voltage drop across the diode, so VIN is slightly lower than the jack's voltage [1].
