---
id: header-analog
board: arduino-uno
name: Analog inputs A0–A5
refdes:
  - AD
category: connector
summary: The 6-pin header for the analog inputs A0 to A5.
status: draft
citations:
  - doc: arduino-uno-rev3-pinout
    page: 1
    section: Pinout
    quote: A0 A1 A3 A4 A5
  - doc: atmega328p
    page: 246
    section: 24. Analog-to-Digital Converter
    quote: 10-bit Resolution
  - doc: atmega328p
    page: 95
    section: 14.3.2 Alternate Functions of Port C
    quote: SDA, 2-wire Serial Interface Data
---

A0 to A5 are the ATmega328P's Port C pins PC0 to PC5 [1]. Each can be routed to the chip's analog-to-digital converter, which turns the voltage into a 10-bit number from 0 to 1023 [2].

They also work as ordinary digital pins. A4 and A5 double as SDA and SCL, the I2C pins, and are wired to the SDA and SCL pins at the other end of the board [3].
