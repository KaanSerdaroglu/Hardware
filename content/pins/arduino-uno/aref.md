---
id: aref
board: arduino-uno
name: AREF
pins:
  - IOH.8
summary: The reference voltage for the analog-to-digital converter.
status: draft
citations:
  - doc: atmega328p
    page: 14
    section: 1.1.8 AREF
    quote: AREF is the analog reference pin for the A/D Converter
  - doc: atmega328p
    page: 246
    section: 24.2 Overview
    quote: Optionally, AVCC or an internal 1.1V reference voltage may be connected to the AREF pin
  - doc: atmega328p
    page: 252
    section: 24.5.2 ADC Voltage Reference
    quote: If the user has a fixed voltage source connected to the AREF pin, the user may not use the
      other reference voltage options in the application
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: C4
    quote: AREF
---

AREF is the reference of the analog-to-digital converter [1]. Each reading compares an input with this voltage: an input equal to the reference reads 1023.

The reference can be AVCC (5 V on the Uno), an internal 1.1 V source, or a voltage you apply to this pin [2]. If you connect a voltage here, do not select the other references in software, or they are shorted to it [3].

Capacitor C4 (100 nF) on this pin filters noise out of the reference [4].
