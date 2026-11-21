---
id: header-digital-high
board: arduino-uno
name: Digital pins 8–13, GND, AREF, SDA, SCL
refdes:
  - IOH
category: connector
summary: The 10-pin header for D8 to D13, plus ground, the analog reference and the I2C pins.
status: draft
citations:
  - doc: arduino-uno-rev3-pinout
    page: 1
    section: Pinout
    quote: D19/SCL D18/SDA AREF GND D13
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: U5B
    quote: L13
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: IOH, AD
    quote: AD4/SDA
  - doc: atmega328p
    page: 14
    section: 1.1.8 AREF
    quote: AREF is the analog reference pin for the A/D Converter
---

This header carries D8 to D13, then GND, AREF, SDA and SCL [1]. D8 to D13 are the ATmega328P's Port B pins PB0 to PB5.

D10 to D13 double as the SPI pins SS, COPI (MOSI), CIPO (MISO) and SCK [1]. D13 also drives the L LED, through a buffer [2].

SDA and SCL are not separate signals: they are wired to A4 and A5, and copied here so I2C shields can find them in the same place on every board [3]. AREF sets the top of the analog-to-digital converter's range [4].
