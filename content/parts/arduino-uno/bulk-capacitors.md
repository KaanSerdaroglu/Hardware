---
id: bulk-capacitors
board: arduino-uno
name: 47 µF electrolytic capacitors
refdes:
  - PC1
  - PC2
category: power
summary: Two large capacitors that steady the voltage before and after the 5 V regulator.
value: 47 µF
status: draft
citations:
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: PC1, PC2
    quote: 47u 47u
---

PC1 sits on the VIN rail, at the input of the 5 V regulator U1, and PC2 on the 5 V rail at its output [1]. Each stores charge: when the load suddenly draws more current, the capacitor supplies it for a moment while the supply catches up, so the voltage dips less.

They are electrolytic capacitors, which pack a lot of capacitance into a small can but are polarised. The schematic marks their + side, which must face the higher voltage [1].
