---
id: fuse
board: arduino-uno
name: Resettable fuse
refdes:
  - F1
category: protection
summary: Protects your computer's USB port if the board draws too much current.
mpn: MF-MSMF050-2
status: draft
citations:
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: F1
    quote: MF-MSMF050-2 500mA
---

F1 sits between the USB connector's 5 V line and the rest of the board. The schematic marks it 500 mA [1].

It is a resettable fuse. If a short circuit or overload draws too much current, it heats up and its resistance rises sharply, cutting the current down. Once the fault is removed and it cools, it conducts again, so nothing needs replacing [1].
