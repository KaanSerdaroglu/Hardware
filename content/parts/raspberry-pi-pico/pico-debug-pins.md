---
id: pico-debug-pins
board: raspberry-pi-pico
name: Debug pins
refdes:
- J2
category: connector
summary: 'The three Serial Wire Debug pins: SWCLK, GND and SWDIO.'
status: draft
citations:
- doc: raspberry-pi-pico
  page: 4
  section: 1. About Raspberry Pi Pico
  quote: 3-pin ARM Serial Wire Debug (SWD) port
- doc: raspberry-pi-pico
  page: 5
  section: 1. About Raspberry Pi Pico
  quote: can reset the system and load and run code without any button presses
- doc: raspberry-pi-pico
  page: 5
  section: 1. About Raspberry Pi Pico
  quote: The SWD port can also be used to interactively debug code running on the RP2040.
---

The three pins at the end away from the USB socket are the debug port [1]. A debugger connected here can reset the RP2040 and load and run a program without pressing any button [2], and stop it to look inside while it runs [3].
