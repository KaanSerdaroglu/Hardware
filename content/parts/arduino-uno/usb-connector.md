---
id: usb-connector
board: arduino-uno
name: USB-B connector
refdes:
  - X2
category: connector
summary: "The USB socket: power for the board and the data link to your computer."
status: draft
citations:
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: X2
    quote: USB-B_TH
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: X2, F1
    quote: XUSB
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: RN3
    quote: 22R
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: X2, L1, Z1, Z2
    quote: USHIELD
---

X2 is a USB type B socket [1]. Its 5 V line passes the resettable fuse F1 before it powers anything on the board [2].

Its data lines, D+ and D−, go to the ATmega16U2 through 22 Ω resistors [3].

The metal shell connects to the USB ground through the ferrite bead L1, and the varistors Z1 and Z2 sit between the data lines and the shell [4].
