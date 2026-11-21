# Arduino UNO Rev3 CAD files

Arduino's official design files for the UNO Rev3 (through-hole ATmega328P, design revision
"Rev3e"), used to generate the 3D board.

| File               | Used for                                                                                    |
| ------------------ | ------------------------------------------------------------------------------------------- |
| `UNO-TH_Rev3e.brd` | Board outline, part positions, pads, traces and silkscreen. Read by `tools/build-board.ts`. |
| `UNO-TH_Rev3e.sch` | Pin names of the ATmega328P (ZU4) and ATmega16U2 (U3), and part numbers in `parts.json`.    |
| `LICENSE.txt`      | Arduino's licence note from the zip (CC BY-SA 4.0).                                         |

**Origin:** `A000066-cad-files.zip` from Arduino's documentation repository,
<https://github.com/arduino/docs-content/blob/main/content/hardware/uno/boards/uno-rev3/downloads/A000066-cad-files.zip>
(served at docs.arduino.cc). Retrieved 21 Nov 2026 at commit `6320ac6f0cf0`.

| File                    | SHA-256                                                            |
| ----------------------- | ------------------------------------------------------------------ |
| `A000066-cad-files.zip` | `532b306cb153846eafc0ca9fe991d7a4dfa0c52dcefafa2efeaebf4b845ec820` |
| `UNO-TH_Rev3e.brd`      | `599de43d9f8a0e1474564f75c732b474fee696529cf7f0cb38ab2511b51261f3` |
| `UNO-TH_Rev3e.sch`      | `f44b5a90b74757e91477fb3adb776ffc556d9ea5dd8cc6ef3c79c1bbba0aee23` |

The zip's `__MACOSX/` resource-fork folder was not kept.

These files replace an earlier copy from a third-party mirror. Compared with that copy, the
official board file adds Arduino's bottom-side production test pads (package `TP-SP`, which the
converter skips because they are not components), the vias and short traces that reach them, and
the connection from fuse F1 to the USBVCC net. Every component and its position is unchanged.

**Licence:** Creative Commons Attribution-ShareAlike 4.0. The generated
`content/boards/arduino-uno/board.json` is a derivative and is shared under CC BY-SA 4.0 with the
rest of `content/`.

"Arduino" and "UNO" are trademarks of Arduino. The 3D model leaves out the trademarked name, logo
and credits printed on the real board, and keeps only functional markings such as pin labels.

To regenerate the board data after changing the converter:

```sh
npm run build:board
```
