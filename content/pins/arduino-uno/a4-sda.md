---
id: a4-sda
board: arduino-uno
name: A4 (SDA)
pins:
  - IOH.9
  - AD.5
summary: Analog input 4, also the I2C data line.
status: draft
citations:
  - doc: arduino-uno-rev3-pinout
    page: 1
    section: Pinout
    quote: D18/SDA
  - doc: atmega328p
    page: 95
    section: 14.3.2 Alternate Functions of Port C
    quote: SDA, 2-wire Serial Interface Data
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: IOH, AD
    quote: AD4/SDA
---

A4 is the ATmega328P's pin PC4 [1]. It can be an analog input, but its other job is SDA, the data line of the 2-wire serial interface, better known as I2C [2].

The SDA pin next to AREF is the same wire, copied there so shields find I2C in the same place on every board [3].
