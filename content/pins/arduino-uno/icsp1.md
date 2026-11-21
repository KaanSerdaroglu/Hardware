---
id: icsp1
board: arduino-uno
name: ATmega16U2 programming pins
pins:
  - ICSP1.1
  - ICSP1.3
  - ICSP1.4
  - ICSP1.5
summary: The USB chip's SPI and reset pins, for reprogramming its firmware.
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

These pins of the ICSP1 header are the ATmega16U2's CIPO (MISO), SCK, COPI (MOSI) and RESET [1].

They connect only to the USB chip, not to the ATmega328P. RESET here is the 16U2's own reset line, held high by a 10 kΩ resistor in RN1 [2].
