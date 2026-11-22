---
id: pico-swclk
board: raspberry-pi-pico
name: SWCLK
pins:
- J2.1
summary: The clock line of the debug port (Serial Wire Debug).
status: draft
citations:
- doc: rp2040
  page: 14
  section: Table 1. Pin Descriptions
  quote: Access to the internal Serial Wire Debug multi-drop bus
---

SWCLK is the clock of the RP2040's Serial Wire Debug port. A debugger uses it, with SWDIO, to stop and inspect both processors and to load programs [1].
