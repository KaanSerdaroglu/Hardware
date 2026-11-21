---
id: mosfet
board: arduino-uno
name: P-channel MOSFET
refdes:
  - T1
category: power
summary: A switch that feeds USB power to the 5 V rail, and opens when an external supply takes over.
mpn: FDN340P
status: draft
citations:
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: T1
    quote: FDN340P
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: U5A, T1
    quote: GATE_CMD
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: RN1
    quote: 10K
---

T1 is a P-channel MOSFET, a transistor used as a switch. It sits between USB power, after the fuse F1, and the board's 5 V rail [1]. Its gate is driven by the op-amp U5 [2].

With USB alone, the op-amp holds the gate low, T1 conducts, and the board runs from USB. When a supply above about 6.6 V is connected to VIN or the DC jack, the op-amp pulls the gate high and T1 turns off. The 5 V regulator U1 then feeds the board, and the two supplies never push against each other [2, 3].
