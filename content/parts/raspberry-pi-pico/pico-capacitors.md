---
id: pico-capacitors
board: raspberry-pi-pico
name: Regulator capacitors
refdes:
- C1
- C2
category: power
summary: Two 47 µF capacitors that smooth the power supply around the regulator.
status: draft
citations:
- doc: raspberry-pi-pico-schematic
  page: 1
  section: C1, C2
  quote: 47u
- doc: raspberry-pi-pico
  page: 21
  section: 4.4. Powerchain
  quote: to keep the output capacitor topped up
---

C1 and C2 are 47 µF ceramic capacitors in the power supply around the regulator U2 [1]. They store charge that keeps the supply steady between the regulator's switching pulses [2].
