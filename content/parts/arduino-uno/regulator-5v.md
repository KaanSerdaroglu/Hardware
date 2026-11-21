---
id: regulator-5v
board: arduino-uno
name: 5 V voltage regulator
refdes:
  - U1
category: power
summary: Turns the higher voltage from the DC jack or VIN pin into the board's 5 V supply.
mpn: NCP1117ST50T3G
status: draft
citations:
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: U1
    quote: NCP1117ST50T3G
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: X1, D1
    quote: PWRIN
  - doc: arduino-uno-rev3-pinout
    page: 1
    section: Pinout
    quote: VIN 7-12V input to the board
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: F1, T1
    quote: USBVCC
---

U1 is a linear regulator: it takes a higher, unsteady voltage in and gives a steady 5 V out. Its input is the VIN rail and its output is the board's 5 V rail [1].

VIN is fed from the DC jack through diode D1, or directly from the VIN header pin [2]. Arduino recommends 7 to 12 V there [3]; the regulator needs some headroom above 5 V, and the extra voltage becomes heat.

When the board runs from USB alone, U1 has no input, and the 5 V rail is fed from USB through the fuse F1 and the MOSFET T1 instead [4].
