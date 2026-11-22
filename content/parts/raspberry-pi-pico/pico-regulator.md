---
id: pico-regulator
board: raspberry-pi-pico
name: 3.3 V buck-boost regulator
refdes:
- U2
category: power
summary: Makes a steady 3.3 V for the RP2040 from anything between about 1.8 V and 5.5 V.
mpn: RT6150B-33GQW
status: draft
citations:
- doc: raspberry-pi-pico-schematic
  page: 1
  section: U2
  quote: RT6150B-33GQW
- doc: raspberry-pi-pico
  page: 21
  section: 4.4. Powerchain
  quote: can seamlessly switch from buck to boost mode
- doc: raspberry-pi-pico
  page: 21
  section: 4.4. Powerchain
  quote: GPIO23 controls the RT6150 PS (Power Save) pin.
- doc: raspberry-pi-pico
  page: 21
  section: 4.4. Powerchain
  quote: Shorting this pin to ground will disable the switcher and put it into a low power state.
---

U2 is a switching regulator, a Richtek RT6150B [1]. It turns the board's input, VSYS, into 3.3 V for the RP2040, stepping the voltage down (buck) or up (boost) as needed, so it works from about 1.8 V to 5.5 V [2].

GPIO23 sets its power-save pin: low, the default, saves power when little current is drawn; high gives a smoother output [3]. Pulling the 3V3_EN pin to ground switches it off [4].
