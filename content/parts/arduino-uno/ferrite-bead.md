---
id: ferrite-bead
board: arduino-uno
name: Ferrite bead
refdes:
  - L1
category: passive
summary: Joins the USB connector's metal shell to the USB ground.
value: BLM21
status: draft
citations:
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: L1
    quote: BLM21
---

L1 is a ferrite bead between the USB connector's metal shell and the USB ground [1].

At DC a ferrite bead is just a piece of wire, but at high frequencies it behaves like a resistor and turns noise into heat. Here it keeps noise picked up by the cable shield out of the board's ground [1].
