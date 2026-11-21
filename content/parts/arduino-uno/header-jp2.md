---
id: header-jp2
board: arduino-uno
name: 2×2 header JP2
refdes:
  - JP2
category: connector
summary: Four holes that bring out spare pins of the ATmega16U2.
status: draft
citations:
  - doc: arduino-uno-rev3-pinout
    page: 5
    section: Solder jumpers and JP2
    quote: ATMEGA16U2 PB4 PB6 PB5 PB7
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: JP2
    quote: 2x2 M - NM
---

JP2 brings out four spare pins of the ATmega16U2: PB4, PB6, PB5 and PB7 [1].

The schematic marks it NM, not mounted, so on most boards it is four empty holes [2]. It is only useful if you write your own firmware for the USB chip.
