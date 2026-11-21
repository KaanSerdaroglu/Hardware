---
id: op-amp
board: arduino-uno
name: Dual op-amp
refdes:
  - U5
category: analog
summary: Two amplifiers in one package. One hands the 5 V rail from USB to an external supply; the
  other drives the pin 13 LED.
mpn: LMV358IDGKR
status: draft
citations:
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: U5
    quote: LMV358IDGKR
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: U5A, RN1
    quote: CMP
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: U5A, T1
    quote: GATE_CMD
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: U5B, RN2
    quote: L13
---

U5 holds two op-amps [1]. The first is a comparator. Two 10 kΩ resistors in RN1 halve the VIN voltage, and U5 compares that half with the 3.3 V rail [2].

When VIN rises above about 6.6 V, so that its half is above 3.3 V, the comparator's output goes high. That turns off the MOSFET T1 and disconnects USB power from the 5 V rail, letting the regulator U1 take over [3].

The second op-amp is a buffer between pin 13 (SCK) and the L LED. Its output follows pin 13 and drives the LED through a 1 kΩ resistor, so the LED's current comes from the op-amp rather than from the ATmega328P's pin [4].
