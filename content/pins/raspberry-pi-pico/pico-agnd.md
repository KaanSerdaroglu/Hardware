---
id: pico-agnd
board: raspberry-pi-pico
name: AGND
pins:
- J0.33
summary: A separate ground for the analog inputs GP26 to GP28, for quieter ADC readings.
status: draft
citations:
- doc: raspberry-pi-pico
  page: 9
  section: 2.1. Raspberry Pi Pico pinout
  quote: AGND is the ground reference for GPIO26-29
---

AGND is the ground reference for the analog-capable pins. A separate analog ground plane runs under those signals and ends at this pin, so ADC readings pick up less noise from the digital circuits [1].
