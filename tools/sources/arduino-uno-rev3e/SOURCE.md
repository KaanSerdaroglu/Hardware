# Arduino UNO Rev3e source files

These are Arduino's official reference design files for the UNO Rev3e (through-hole
ATmega328P version), used to generate the 3D board in the microcontroller lab.

| File                              | Used for                                                                                    |
| --------------------------------- | ------------------------------------------------------------------------------------------- |
| `UNO-TH_Rev3e_Eagle.brd`          | Board outline, part positions, pads, traces and silkscreen. Read by `tools/build-board.ts`. |
| `UNO-TH_Rev3e_BOM.csv`            | Part names and manufacturer part numbers in `content/boards/arduino-uno/parts.json`.        |
| `UNO-TH_Rev3e_Pick-and-Place.mnt` | Cross-check of part positions.                                                              |
| `UNO-TH_Rev3e_Image-Top.jpg`      | Reference photo for checking the 3D model by eye. Not shipped with the app.                 |
| `README.md`                       | The mirror's own notes and attributions.                                                    |

**Origin:** Arduino (arduino.cc), retrieved from the mirror at
<https://github.com/newmatik-old/zzz_uno> (the original download is
`https://content.arduino.cc/assets/UNO-TH_Rev3e-reference.zip`).

**Licence:** Arduino publishes its board designs under Creative Commons
Attribution-ShareAlike (CC BY-SA). The generated `content/boards/arduino-uno/board.json`
is a derivative and is shared under CC BY-SA 4.0 with the rest of `content/`.

"Arduino" and "UNO" are trademarks of Arduino. The 3D model leaves out the trademarked
name, logo and credits printed on the real board, and keeps only functional markings such as
pin labels.

To regenerate the board data after changing the converter:

```sh
npm run build:board
```
