---
id: pico-gp13
board: raspberry-pi-pico
name: GP13
pins:
- J0.17
summary: 'RP2040 GPIO13: SPI1 CSn, UART0 RX, I2C0 SCL, PWM6 B.'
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
  quote: 13 SPI1 CSn UART0 RX I2C0 SCL PWM6 B SIO PIO0 PIO1 USB VBUS DET
- doc: rp2040
  page: 15
  section: Table 3. GPIO bank 0 function descriptions
  quote: The SIO function (F5) must be selected for the processors to drive a GPIO
---

GP13 is the RP2040's GPIO13, wired straight out to this pin [1].

The chip connects one of its blocks to each GPIO at a time. On GPIO13 those are SPI1 CSn, UART0 RX, I2C0 SCL or PWM6 B. The SIO block, through which the program drives the pin itself, and the two PIO blocks can use it too [2, 3].
