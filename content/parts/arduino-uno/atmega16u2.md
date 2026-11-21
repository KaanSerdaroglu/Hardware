---
id: atmega16u2
board: arduino-uno
name: ATmega16U2 USB interface chip
refdes:
  - U3
category: usb-interface
summary: A second, smaller microcontroller with USB built in. It links your computer's USB port to
  the ATmega328P's serial pins.
mpn: ATMEGA16U2-MU
status: draft
citations:
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: U3
    quote: ATMEGA16U2-MU(R)
  - doc: arduino-uno-rev3-pinout
    page: 4
    section: ATmega16U2 and ICSP headers
    quote: D+USB D+
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: RN4, U3
    quote: M8TXD
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: U3
    quote: TXLED
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: U3, C5
    quote: DTR
  - doc: arduino-uno-rev3-pinout
    page: 5
    section: Solder jumpers and JP2
    quote: Cut the solder jumper to disable auto-reset
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: Y1
    quote: 16MHz
  - doc: arduino-uno-rev3-pinout
    page: 5
    section: Solder jumpers and JP2
    quote: ATMEGA16U2 PB4 PB6 PB5 PB7
---

Your computer speaks USB, but the ATmega328P only has a plain serial port. U3 bridges the two: it is a small microcontroller of its own [1], with USB data pins D+ and D− wired to the USB connector [2]. Its serial pins connect to the ATmega328P's RX and TX through 1 kΩ resistors [3].

Its pins also drive the TX and RX LEDs, so the LEDs show traffic on the USB chip's side [4].

U3 can also restart the main chip. A pulse on its DTR line passes through capacitor C5 to the ATmega328P's RESET pin [5]. This is the auto-reset that lets an upload start without pressing the button; cutting the RESET-EN solder jumper disables it [6].

U3 has its own 16 MHz crystal, Y1, and its own programming header, ICSP1 [7]. Four spare pins, PB4 to PB7, reach the unpopulated header JP2 [8].
