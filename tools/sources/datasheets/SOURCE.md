# Datasheets kept out of git

PDFs in this folder are copyrighted by their makers and may not be redistributed, so they are
listed in `.gitignore` and never shipped with the app. The app links to the official copy
instead (`license: "link-only"` in `content/datasheets/registry.json`). A local copy is only
needed to run `npm run extract:datasheets`, which lets `npm run check:content` verify that every
quote is on its cited page.

Save each file under the name shown, then check its SHA-256 against the registry entry
(`shasum -a 256 <file>`); `npm run extract:datasheets` also fails on a mismatch.

| File             | Document                                                     | Official source                                                                                                                                                             |
| ---------------- | ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `atmega328p.pdf` | Microchip ATmega48A/PA/88A/PA/168A/PA/328/P, rev DS40002061B | Arduino's copy, `static/resources/datasheets/ATmega48A-PA-88A-PA-168A-PA-328-P-DS-DS40002061B.pdf` in <https://github.com/arduino/docs-content> (served at docs.arduino.cc) |

Retrieved 21 Nov 2026 from the `docs-content` repository (`raw.githubusercontent.com`), file last
changed there at commit `bb9e2a6c0d97`.

Arduino's own schematic and pinout are CC BY-SA 4.0 and are hosted with the app in
`public/datasheets/`, so they are not stored here.
