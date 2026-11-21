---
id: solder-jumpers
board: arduino-uno
name: Solder jumpers
refdes:
  - GROUND
  - RESET-EN
category: other
summary: Two copper bridges on the board that change how it is wired.
status: draft
citations:
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: RESET-EN, GROUND
    quote: RESET-EN
  - doc: arduino-uno-rev3-pinout
    page: 5
    section: Solder jumpers and JP2
    quote: Cut the solder jumper to disable auto-reset
---

GROUND joins the USB ground to the board's main ground [1].

RESET-EN connects the auto-reset circuit to the ATmega328P's RESET pin. Cutting its trace disables auto-reset, so the board no longer restarts when software opens the serial port [2].
