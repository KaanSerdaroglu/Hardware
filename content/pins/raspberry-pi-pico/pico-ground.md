---
id: pico-ground
board: raspberry-pi-pico
name: Ground
pins:
- J0.3
- J0.8
- J0.13
- J0.18
- J0.23
- J0.28
- J0.38
- J2.2
summary: 'The 0 V reference shared by the whole board: seven pins on the edges and one debug pin.'
status: draft
citations:
- doc: raspberry-pi-pico-pinout
  page: 1
  section: Pinout
- doc: raspberry-pi-pico-schematic
  page: 1
  section: J0, J2
  quote: CON_PICO_3W
---

These pins are the board's ground, 0 V. Seven of them are spread along the two long edges, and the middle one of the three debug pins is ground too [1, 2].
