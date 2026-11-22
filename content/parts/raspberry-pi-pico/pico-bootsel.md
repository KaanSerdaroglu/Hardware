---
id: pico-bootsel
board: raspberry-pi-pico
name: BOOTSEL button
refdes:
- SW1
category: mechanical
summary: Held down at power-up, it starts the USB boot code instead of the program in flash.
mpn: TP-1221U-K9K5325
status: draft
citations:
- doc: raspberry-pi-pico-schematic
  page: 1
  section: SW1
  quote: BOOTSEL
- doc: raspberry-pi-pico
  page: 20
  section: 4.1. Programming the flash
  quote: hold the BOOTSEL button down during board power-up
- doc: raspberry-pi-pico
  page: 20
  section: 4.1. Programming the flash
  quote: The Pico will then appear as a USB Mass Storage Device.
- doc: raspberry-pi-pico-schematic
  page: 1
  section: SW1
  quote: Disable Flash boot
---

SW1 is the BOOTSEL button [1]. Hold it down while the Pico powers up [2], and it shows up on your computer as a USB drive to copy a new program onto [3].

It works by disabling the boot from flash, so the RP2040 starts its USB boot code from ROM instead [4]. The simulated Pico always starts the program in flash.
