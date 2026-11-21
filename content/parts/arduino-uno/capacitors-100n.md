---
id: capacitors-100n
board: arduino-uno
name: 100 nF capacitors
refdes:
  - C1
  - C2
  - C4
  - C5
  - C6
  - C7
  - C10
category: passive
summary: Small capacitors that keep the supply clean next to each chip, plus two with special jobs.
value: 100 nF
status: draft
citations:
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: C1, C2, C4, C5, C6, C7, C10
    quote: 100n
  - doc: atmega328p
    page: 246
    section: 24.2 Overview
    quote: The voltage reference may be externally decoupled at the AREF pin by a capacitor for better
      noise performance
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: C5
    quote: DTR
---

Most of these are decoupling capacitors, placed between 5 V and ground close to a chip [1]. When a chip switches, it draws short bursts of current; the capacitor supplies them on the spot, so the rail stays steady.

C4 decouples the AREF pin, which the datasheet suggests for a cleaner analog reference [2]. C10 and the inductor L2 filter the ATmega328P's analog supply [1].

C5 is different: it carries the auto-reset pulse from the ATmega16U2's DTR line to the ATmega328P's RESET pin [3].
