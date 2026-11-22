---
id: pico-inductor
board: raspberry-pi-pico
name: Regulator inductor
refdes:
- L1
category: power
summary: The 2.2 µH inductor of the buck-boost regulator's circuit.
status: draft
citations:
- doc: raspberry-pi-pico-schematic
  page: 1
  section: L1
  quote: L1
- doc: raspberry-pi-pico
  page: 21
  section: 4.4. Powerchain
  quote: can maintain an output voltage of 3.3 V from a wide range of input voltages
---

L1 is a 2.2 µH inductor in the power supply, part of the switching regulator U2's circuit [1]. With it, U2 can make 3.3 V from an input voltage that is lower or higher than that [2].
