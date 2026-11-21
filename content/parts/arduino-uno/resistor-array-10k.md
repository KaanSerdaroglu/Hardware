---
id: resistor-array-10k
board: arduino-uno
name: 10 kΩ resistor array
refdes:
  - RN1
category: passive
summary: "Four 10 kΩ resistors in one package: two reset pull-ups and a voltage divider."
value: 4 × 10 kΩ
status: draft
citations:
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: RN1
    quote: 10K
---

RN1 holds four 10 kΩ resistors in one package [1].

Two of them form a divider that halves the VIN voltage for the op-amp U5, which uses it to choose between USB and external power. The other two pull the RESET lines of the ATmega328P and of the ATmega16U2 up to 5 V, so each chip runs until something pulls its reset low [1].
