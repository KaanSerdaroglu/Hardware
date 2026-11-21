---
id: vin
board: arduino-uno
name: VIN
pins:
  - POWER.8
summary: The raw supply voltage, in or out.
status: draft
citations:
  - doc: arduino-uno-rev3-pinout
    page: 1
    section: Pinout
    quote: VIN 7-12V input to the board
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: POWER, D1, U1
    quote: VIN
---

VIN is the input of the 5 V regulator U1 [2]. Arduino recommends 7 to 12 V here [1].

It works both ways. With a supply in the DC jack, VIN carries that voltage, less the drop across diode D1, out to a shield. Without one, you can power the board by feeding VIN directly [2].
