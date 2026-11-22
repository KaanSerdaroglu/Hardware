---
id: pico-flash
board: raspberry-pi-pico
name: 2 MB flash memory
refdes:
- U3
category: other
summary: The 2 MB flash chip that holds the program; the RP2040 runs it straight from here.
mpn: W25Q16JVUXIQ
status: draft
citations:
- doc: raspberry-pi-pico
  page: 4
  section: 1. About Raspberry Pi Pico
  quote: RP2040 microcontroller with 2 MB Flash
- doc: raspberry-pi-pico
  page: 5
  section: 1. About Raspberry Pi Pico
  quote: flash (Winbond W25Q16JV)
- doc: raspberry-pi-pico
  page: 4
  section: 1. About Raspberry Pi Pico
  quote: External Quad-SPI Flash with eXecute In Place (XIP) and 16 kB on-chip cache
- doc: raspberry-pi-pico
  page: 20
  section: 4.1. Programming the flash
  quote: will write this file to the Flash and restart the Pico
---

U3 holds the Pico's program: 2 MB of flash memory [1], a Winbond W25Q16JV [2].

The RP2040 reads it over a four-wire (Quad-SPI) bus and runs the program in place, with a 16 kB cache on the chip to keep that fast [3].

A new program gets here when you copy a .uf2 file onto the Pico while it shows up as a USB drive [4].
