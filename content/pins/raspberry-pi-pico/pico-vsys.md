---
id: pico-vsys
board: raspberry-pi-pico
name: VSYS
pins:
- J0.39
summary: The board's main power input, 1.8 V to 5.5 V, which the regulator turns into 3.3 V.
status: draft
citations:
- doc: raspberry-pi-pico
  page: 9
  section: 2.1. Raspberry Pi Pico pinout
  quote: VSYS is the main system input voltage
---

VSYS is the board's main input voltage, anywhere from 1.8 V to 5.5 V. The on-board switching regulator makes the 3.3 V for the RP2040 from it [1].
