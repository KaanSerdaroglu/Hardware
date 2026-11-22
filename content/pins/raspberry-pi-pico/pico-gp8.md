---
id: pico-gp8
board: raspberry-pi-pico
name: GP8
pins:
- J0.11
summary: 'RP2040 GPIO8: SPI1 RX, UART1 TX, I2C0 SDA, PWM4 A.'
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
  quote: 8 SPI1 RX UART1 TX I2C0 SDA PWM4 A SIO PIO0 PIO1 USB VBUS EN
- doc: rp2040
  page: 15
  section: Table 3. GPIO bank 0 function descriptions
  quote: The SIO function (F5) must be selected for the processors to drive a GPIO
---

GP8 is the RP2040's GPIO8, wired straight out to this pin [1].

The chip connects one of its blocks to each GPIO at a time. On GPIO8 those are SPI1 RX, UART1 TX, I2C0 SDA or PWM4 A. The SIO block, through which the program drives the pin itself, and the two PIO blocks can use it too [2, 3].
