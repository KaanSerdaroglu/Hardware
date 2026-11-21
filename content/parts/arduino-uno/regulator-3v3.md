---
id: regulator-3v3
board: arduino-uno
name: 3.3 V voltage regulator
refdes:
  - U2
category: power
summary: Makes the 3.3 V supply for the 3V3 pin from the 5 V rail.
mpn: LP2985-33DBVR
status: draft
citations:
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: U2
  - doc: arduino-uno-rev3-pinout
    page: 1
    section: Pinout
    quote: MAXIMUM current per +3.3V pin is 50mA
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: U2, C3
    quote: +3V3
---

U2 is a small linear regulator. It takes the 5 V rail and makes 3.3 V, which goes to the 3V3 header pin and to the op-amp U5, which uses it as a reference voltage [1].

It is a small part, and Arduino rates the 3V3 pin for at most 50 mA [2]. Capacitor C3 (1 µF) on its output keeps the voltage steady when the load changes [3].
