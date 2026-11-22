---
id: pico-usb
board: raspberry-pi-pico
name: Micro-USB socket
refdes:
- J1
category: connector
summary: Powers the board and connects the RP2040's own USB controller to your computer.
mpn: 690-005-298-486
status: draft
citations:
- doc: raspberry-pi-pico
  page: 4
  section: 1. About Raspberry Pi Pico
  quote: Micro-USB B port for power and data (and for reprogramming the Flash)
- doc: raspberry-pi-pico
  page: 4
  section: 1. About Raspberry Pi Pico
  quote: On-board USB1.1 (device or host)
- doc: raspberry-pi-pico
  page: 10
  section: 2.2. Surface-mount footprint
  quote: The USB connector on Pico is a through-hole part, which provides it with mechanical strength.
---

J1 brings power and data to the Pico, and is how new programs are copied onto it [1]. Its data lines go straight to the RP2040's own USB controller [2].

It is a through-hole part, soldered through the board, which makes it strong [3].
