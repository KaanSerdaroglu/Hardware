---
id: led-l
board: arduino-uno
name: Pin 13 LED (L)
refdes:
  - L
category: indicator
summary: The LED your first Blink sketch flashes, on pin 13.
value: Yellow
status: draft
citations:
  - doc: arduino-uno-rev3-pinout
    page: 1
    section: Pinout
    quote: LED_BUILTIN
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: U5B, RN2, L
    quote: L13
---

L is the built-in LED, connected to pin 13 [1].

It is not driven by the ATmega328P directly. Pin 13 (SCK) goes into the op-amp U5, wired as a buffer, and the op-amp drives the LED through a 1 kΩ resistor in RN2 [2].

Because it follows the SCK line, the L LED also flickers whenever SPI is busy, for example while a programmer uses the ICSP header [2].
