---
id: icsp-328p
board: arduino-uno
name: ICSP header for the ATmega328P
refdes:
  - ICSP
category: connector
summary: A 2×3 header for programming the ATmega328P directly over SPI.
status: draft
citations:
  - doc: atmega328p
    page: 303
    section: 28.8 Serial Downloading
    quote: Both the Flash and EEPROM memory arrays can be programmed using the serial SPI bus while
      RESET is pulled to GND
  - doc: arduino-uno-rev3-pinout
    page: 4
    section: ATmega16U2 and ICSP headers
    quote: 1 CIPO 2 +5V 3 SCK 4 COPI 5 RESET 6 GND ICSP
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: ICSP
    quote: MISO
---

ICSP stands for in-circuit serial programming. A programmer plugged in here can write the ATmega328P's flash and EEPROM over SPI while it holds RESET low, even if the chip has no boot program [1].

Its six pins are CIPO (MISO), 5V, SCK, COPI (MOSI), RESET and GND [2]. The three SPI pins are the same wires as D12, D13 and D11, so SPI shields can use this header too [3].
