---
id: pico-3v3
board: raspberry-pi-pico
name: 3V3(OUT)
pins:
- J0.36
summary: The 3.3 V supply the regulator makes for the RP2040; it can power small circuits too.
status: draft
citations:
- doc: raspberry-pi-pico
  page: 9
  section: 2.1. Raspberry Pi Pico pinout
  quote: 3V3 is the main 3.3 V supply to RP2040 and its I/O
---

This pin is the main 3.3 V supply of the RP2040 and its I/O, made by the on-board regulator. It can power outside circuits too; Raspberry Pi recommends keeping that load under 300 mA [1].
