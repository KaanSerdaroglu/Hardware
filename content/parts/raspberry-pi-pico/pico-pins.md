---
id: pico-pins
board: raspberry-pi-pico
name: 40 pins
refdes:
- J0
category: connector
summary: 'The 40 pins along the long edges: GPIO, ground and power. Click one to see what it does.'
status: draft
citations:
- doc: raspberry-pi-pico
  page: 4
  section: 1. About Raspberry Pi Pico
  quote: through-hole pins also with edge castellations
- doc: raspberry-pi-pico
  page: 7
  section: 2. Mechanical specification
  quote: with the 40 main user pins on a 2.54 mm (0.1″) pitch grid
- doc: raspberry-pi-pico
  page: 4
  section: 1. About Raspberry Pi Pico
  quote: Exposes 26 multi-function 3.3 V General Purpose I/O (GPIO)
---

The 40 pins along the two long edges are holes with half-holes cut into the board's edge, so the Pico can take pin headers or be soldered flat onto another board [1]. They sit 2.54 mm apart, like any breadboard [2].

26 of them are GPIO pins of the RP2040, at 3.3 V; the rest are ground and power [3]. Click a pin to see its card.
