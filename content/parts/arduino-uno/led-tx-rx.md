---
id: led-tx-rx
board: arduino-uno
name: TX and RX LEDs
refdes:
  - TX
  - RX
category: indicator
summary: Two LEDs that show serial traffic through the USB chip.
value: Yellow
status: draft
citations:
  - doc: arduino-uno-rev3-pinout
    page: 1
    section: Pinout
    quote: TX LED RX LED
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: RX, TX, U3
    quote: RXLED
---

The TX and RX LEDs show data moving between USB and the board [1].

They are driven by the ATmega16U2, the USB chip, not by the ATmega328P. Each LED connects from 5 V through a 1 kΩ resistor in RN2 to a 16U2 pin, so the chip lights it by pulling that pin low [2].
