---
id: pico-adc-vref
board: raspberry-pi-pico
name: ADC_VREF
pins:
- J0.35
summary: The ADC's supply and reference voltage, filtered from 3.3 V on the board.
status: draft
citations:
- doc: raspberry-pi-pico
  page: 9
  section: 2.1. Raspberry Pi Pico pinout
  quote: ADC_VREF is the ADC power supply (and reference) voltage
---

ADC_VREF is the ADC's supply and reference voltage. The Pico makes it by filtering the 3.3 V supply, and an external reference can be connected here for better ADC accuracy [1].
