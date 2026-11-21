---
id: led-on
board: arduino-uno
name: Power LED (ON)
refdes:
  - ON
category: indicator
summary: The green LED that shows the board has 5 V.
value: Green
status: draft
citations:
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: ON, RN4
    quote: GREEN
---

The ON LED lights whenever the 5 V rail is powered, whether the power comes from USB or the DC jack [1].

It connects from 5 V to ground through two 1 kΩ resistors in RN4, wired side by side, which act as one 500 Ω resistor [1].
