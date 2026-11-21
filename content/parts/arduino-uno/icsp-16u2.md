---
id: icsp-16u2
board: arduino-uno
name: ICSP header for the ATmega16U2
refdes:
  - ICSP1
category: connector
summary: A second 2×3 programming header, for the USB chip.
status: draft
citations:
  - doc: arduino-uno-rev3-pinout
    page: 4
    section: ATmega16U2 and ICSP headers
    quote: 1 CIPO 2 +5V 3 SCK 4 COPI 5 RESET 6 GND ICSP1
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: ICSP1, U3
    quote: RESET2
---

ICSP1 programs the ATmega16U2, the USB chip, the same way the ICSP header programs the main chip [1].

Its RESET pin is the 16U2's own reset line, separate from the ATmega328P's, and its SPI pins go only to the 16U2 [2].
