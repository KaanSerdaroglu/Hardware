---
id: pico-fet
board: raspberry-pi-pico
name: ADC3 isolation transistor
refdes:
- Q1
category: power
summary: A small switch that stops current leaking through the ADC3 input when the 3.3 V supply is off.
mpn: DMG1012T
status: draft
citations:
- doc: raspberry-pi-pico-schematic
  page: 1
  section: Q1
  quote: DMG1012T
- doc: raspberry-pi-pico
  page: 21
  section: 4.4. Powerchain
  quote: VSYS is R-C filtered and divided by 3
- doc: raspberry-pi-pico-schematic
  page: 1
  section: Q1
  quote: FET stops leakage through ADC3 pin diode into 3V3 net
---

Q1 is a small MOSFET, used as a switch [1]. It sits on the RP2040's ADC3 input, which measures VSYS divided by three [2].

When the 3.3 V supply is off but VSYS is still there, Q1 stops current leaking through the ADC pin's protection diode into the 3.3 V supply [3].
