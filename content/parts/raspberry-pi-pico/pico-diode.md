---
id: pico-diode
board: raspberry-pi-pico
name: VBUS diode
refdes:
- D1
category: power
summary: The Schottky diode that feeds USB's 5 V into VSYS, the board's main supply.
mpn: MBR120VLSFT1G
status: draft
citations:
- doc: raspberry-pi-pico
  page: 21
  section: 4.4. Powerchain
  quote: VBUS is the 5 V input from the micro-USB port, which is fed through a Schottky diode to generate
    VSYS.
- doc: raspberry-pi-pico
  page: 21
  section: 4.4. Powerchain
  quote: adds flexibility by allowing power ORing of different supplies into VSYS
- doc: raspberry-pi-pico
  page: 21
  section: 4.5. Powering Pico
  quote: so VSYS becomes VBUS minus the Schottky diode drop
---

D1 sits between VBUS, the 5 V from USB, and VSYS, the board's main supply [1]. Because a diode only lets current through one way, another supply can feed VSYS too without pushing current back into USB [2].

The price is a small voltage drop: VSYS is VBUS minus the diode's drop [3].
