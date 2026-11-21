---
id: a5-scl
board: arduino-uno
name: A5 (SCL)
pins:
  - IOH.10
  - AD.6
summary: Analog input 5, also the I2C clock line.
status: draft
citations:
  - doc: arduino-uno-rev3-pinout
    page: 1
    section: Pinout
    quote: D19/SCL
  - doc: atmega328p
    page: 95
    section: 14.3.2 Alternate Functions of Port C
    quote: SCL, 2-wire Serial Interface Clock
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: IOH, AD
    quote: AD5/SCL
---

A5 is the ATmega328P's pin PC5 [1]. It can be an analog input, but its other job is SCL, the clock line of the 2-wire serial interface (I2C) [2].

The SCL pin at the end of the digital header is the same wire [3].
