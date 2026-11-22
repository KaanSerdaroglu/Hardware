---
id: pico-led
board: raspberry-pi-pico
name: LED on GP25
refdes:
- D2
category: indicator
summary: The board's green LED, driven by GPIO25.
mpn: QSME-C194
status: draft
citations:
- doc: raspberry-pi-pico
  page: 8
  section: 2.1. Raspberry Pi Pico pinout
  quote: GPIO25 OP Connected to user LED
- doc: raspberry-pi-pico-schematic
  page: 1
  section: D2
  quote: Green
- doc: raspberry-pi-pico
  page: 20
  section: 4.2. General purpose I/O
  quote: The Pico exposes 26 of the 30 possible RP2040 GPIO pins by routing them straight out to Pico header pins
---

D2 is the Pico's one LED, driven by the RP2040's GPIO25 [1]. It is green [2].

GPIO25 is not one of the pins brought out to the edges, so the LED is always free for the program to use [3]. The Blink demo switches it on and off.
