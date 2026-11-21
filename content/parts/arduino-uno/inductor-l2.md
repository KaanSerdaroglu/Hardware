---
id: inductor-l2
board: arduino-uno
name: 10 µH inductor
refdes:
  - L2
category: passive
summary: With C10, filters the ATmega328P's analog supply.
value: 10 µH
status: draft
citations:
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: L2
    quote: 10uH
  - doc: atmega328p
    page: 14
    section: 1.1.7 AVCC
    quote: If the ADC is used, it should be connected to VCC through a low-pass filter
---

L2 connects the 5 V rail to the ATmega328P's AVCC pin, which powers its analog-to-digital converter. Capacitor C10 (100 nF) goes from AVCC to ground [1].

Together they make the low-pass filter the datasheet asks for when the ADC is used. It lets the steady 5 V through and blocks the fast noise from the digital circuits [2].
