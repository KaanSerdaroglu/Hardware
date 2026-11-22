---
id: pico-crystal
board: raspberry-pi-pico
name: 12 MHz crystal
refdes:
- X1
category: clock
summary: The RP2040's precise 12 MHz clock source.
status: draft
citations:
- doc: raspberry-pi-pico-schematic
  page: 1
  section: X1
  quote: 12MHz
- doc: rp2040
  page: 13
  section: 1.4.2. Pin Descriptions
  quote: The USB bootloader requires a 12 MHz crystal or 12 MHz clock input.
- doc: raspberry-pi-pico
  page: 4
  section: 1. About Raspberry Pi Pico
  quote: On-chip PLL allows variable core frequency
---

X1 is a 12 MHz crystal on the RP2040's XIN and XOUT pins [1]. It gives the chip an accurate clock; the USB boot code in its ROM needs exactly 12 MHz [2].

The RP2040 multiplies it up with its PLLs to run the processors much faster [3].
