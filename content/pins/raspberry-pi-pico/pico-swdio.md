---
id: pico-swdio
board: raspberry-pi-pico
name: SWDIO
pins:
- J2.3
summary: The data line of the debug port (Serial Wire Debug).
status: draft
citations:
- doc: rp2040
  page: 14
  section: Table 1. Pin Descriptions
  quote: Provides debug access to both processors, and can be used to download code.
---

SWDIO is the data line of the RP2040's Serial Wire Debug port. Through it a debugger reaches both processors, and can load programs [1].
