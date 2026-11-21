---
id: capacitors-1u
board: arduino-uno
name: 1 µF capacitors
refdes:
  - C3
  - C8
category: passive
summary: Steady the 3.3 V output and the USB chip's internal supply.
value: 1 µF
status: draft
citations:
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: C3
    quote: +3V3
  - doc: arduino-uno-rev3-pinout
    page: 4
    section: ATmega16U2 and ICSP headers
    quote: UCAPGND
---

C3 sits on the output of the 3.3 V regulator U2 and keeps that voltage steady [1].

C8 sits on the ATmega16U2's UCAP pin, which needs a capacitor to ground for the chip's internal USB supply [2].
