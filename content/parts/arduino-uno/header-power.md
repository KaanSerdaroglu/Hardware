---
id: header-power
board: arduino-uno
name: Power pins
refdes:
  - POWER
category: connector
summary: The 8-pin header that gives shields the board's supplies and reset.
status: draft
citations:
  - doc: arduino-uno-rev3-pinout
    page: 1
    section: Pinout
    quote: IOREF NC +3V3 +5V GND GND VIN
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: POWER
    quote: VIN
  - doc: arduino-uno-rev3-pinout
    page: 1
    section: Pinout
    quote: VIN 7-12V input to the board
---

From one end, the power header has a pin with no connection (NC), IOREF, RESET, 3V3, 5V, two GND pins and VIN [1].

IOREF is tied to the 5 V rail so a shield can see which logic voltage the board uses. RESET is the ATmega328P's reset line, and 3V3 and 5V are the board's regulated supplies [2].

VIN works both ways. It carries the DC jack's voltage, after the protection diode D1, out to a shield, or you can feed the board through it [2]. Arduino recommends 7 to 12 V [3].
