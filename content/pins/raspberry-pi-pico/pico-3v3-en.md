---
id: pico-3v3-en
board: raspberry-pi-pico
name: 3V3_EN
pins:
- J0.37
summary: 'The regulator''s enable pin: pull it low to switch off 3.3 V and the RP2040 with it.'
status: draft
citations:
- doc: raspberry-pi-pico
  page: 9
  section: 2.1. Raspberry Pi Pico pinout
  quote: 3V3_EN connects to the on-board SMPS enable pin
---

3V3_EN is wired to the regulator's enable pin and pulled up to VSYS. Shorting it to ground switches off the 3.3 V supply, which also powers down the RP2040 [1].
