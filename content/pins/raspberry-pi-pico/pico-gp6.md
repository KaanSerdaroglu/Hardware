---
id: pico-gp6
board: raspberry-pi-pico
name: GP6
pins:
- J0.9
summary: 'RP2040 GPIO6: SPI0 SCK, UART1 CTS, I2C1 SDA, PWM3 A.'
status: draft
citations:
- doc: raspberry-pi-pico
  page: 20
  section: 4.2. General purpose I/O
  quote: The Pico exposes 26 of the 30 possible RP2040 GPIO pins by routing them straight out to Pico
    header pins
- doc: rp2040
  page: 14
  section: Table 2. GPIO Bank 0 Functions
  quote: 6 SPI0 SCK UART1 CTS I2C1 SDA PWM3 A SIO PIO0 PIO1 USB OVCUR DET
- doc: rp2040
  page: 15
  section: Table 3. GPIO bank 0 function descriptions
  quote: The SIO function (F5) must be selected for the processors to drive a GPIO
---

GP6 is the RP2040's GPIO6, wired straight out to this pin [1].

The chip connects one of its blocks to each GPIO at a time. On GPIO6 those are SPI0 SCK, UART1 CTS, I2C1 SDA or PWM3 A. The SIO block, through which the program drives the pin itself, and the two PIO blocks can use it too [2, 3].
