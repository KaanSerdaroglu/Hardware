---
id: header-digital-low
board: arduino-uno
name: Digital pins 0–7
refdes:
  - IOL
category: connector
summary: The 8-pin header for digital pins D0 to D7, including the serial pins.
status: draft
citations:
  - doc: arduino-uno-rev3-pinout
    page: 1
    section: Pinout
    quote: D1/TX D0/RX
  - doc: atmega328p
    page: 13
    section: 1.1.6 Port D (PD7:0)
    quote: Port D is an 8-bit bi-directional I/O port with internal pull-up resistors
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: RN4, U3
    quote: M8RXD
  - doc: arduino-uno-rev3-pinout
    page: 1
    section: Pinout
    quote: MAXIMUM current per I/O pin is 20mA
---

This header carries D0 to D7 [1]. All eight are pins of the ATmega328P's Port D, PD0 to PD7, and each can be an input or an output, with an optional internal pull-up resistor [2].

D0 and D1 are also the serial port, RX and TX. They are wired to the USB chip through 1 kΩ resistors, so they are shared with uploads and the serial monitor [3].

Pins marked ~ (D3, D5 and D6) can output PWM [1]. Arduino rates each I/O pin for at most 20 mA [4].
