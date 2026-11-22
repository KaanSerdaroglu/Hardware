---
id: pico-run
board: raspberry-pi-pico
name: RUN
pins:
- J0.30
summary: 'The RP2040''s enable pin: pull it low to reset the chip.'
status: draft
citations:
- doc: raspberry-pi-pico
  page: 9
  section: 2.1. Raspberry Pi Pico pinout
  quote: RUN is the RP2040 enable pin
- doc: rp2040
  page: 14
  section: Table 1. Pin Descriptions
  quote: Global asynchronous reset pin. Reset when driven low, run when driven high.
---

RUN is the RP2040's enable pin, pulled up inside the chip. Shorting it to ground resets the chip [1].

The chip is held in reset while the pin is low and runs again when it is released [2].
