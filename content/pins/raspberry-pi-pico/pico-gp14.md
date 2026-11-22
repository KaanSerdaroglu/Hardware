---
id: pico-gp14
board: raspberry-pi-pico
name: GP14
pins:
- J0.19
summary: 'RP2040 GPIO14: SPI1 SCK, UART0 CTS, I2C1 SDA, PWM7 A.'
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
  quote: 14 SPI1 SCK UART0 CTS I2C1 SDA PWM7 A SIO PIO0 PIO1 USB VBUS EN
- doc: rp2040
  page: 15
  section: Table 3. GPIO bank 0 function descriptions
  quote: The SIO function (F5) must be selected for the processors to drive a GPIO
---

GP14 is the RP2040's GPIO14, wired straight out to this pin [1].

The chip connects one of its blocks to each GPIO at a time. On GPIO14 those are SPI1 SCK, UART0 CTS, I2C1 SDA or PWM7 A. The SIO block, through which the program drives the pin itself, and the two PIO blocks can use it too [2, 3].
