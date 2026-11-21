---
id: dc-jack
board: arduino-uno
name: DC power jack
refdes:
  - X1
category: connector
summary: A barrel socket for an external power supply.
status: draft
citations:
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: X1
    quote: POWERSUPPLY_DC21MMX
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: X1, D1
    quote: PWRIN
  - doc: arduino-uno-rev3-pinout
    page: 1
    section: Pinout
    quote: VIN 7-12V input to the board
---

X1 is a barrel jack for an external supply such as a wall adapter or a battery pack [1].

Its supply contact feeds diode D1, which blocks current if the plug has the wrong polarity. After the diode, the voltage becomes the VIN rail, which feeds the 5 V regulator U1 and the VIN header pin [2]. Arduino recommends 7 to 12 V [3].
