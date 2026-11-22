---
id: pico-gp22
board: raspberry-pi-pico
name: GP22
pins:
- J0.29
summary: 'RP2040 GPIO22: SPI0 SCK, UART1 CTS, I2C1 SDA, PWM3 A, CLOCK GPIN1.'
status: draft
citations:
- doc: raspberry-pi-pico
  page: 20
  section: 4.2. General purpose I/O
  quote: The Pico exposes 26 of the 30 possible RP2040 GPIO pins by routing them straight out to Pico
    header pins
- doc: rp2040
  page: 15
  section: Table 2. GPIO Bank 0 Functions
  quote: 22 SPI0 SCK UART1 CTS I2C1 SDA PWM3 A SIO PIO0 PIO1 CLOCK GPIN1 USB VBUS DET
- doc: rp2040
  page: 15
  section: Table 3. GPIO bank 0 function descriptions
  quote: The SIO function (F5) must be selected for the processors to drive a GPIO
---

GP22 is the RP2040's GPIO22, wired straight out to this pin [1].

The chip connects one of its blocks to each GPIO at a time. On GPIO22 those are SPI0 SCK, UART1 CTS, I2C1 SDA, PWM3 A or CLOCK GPIN1. The SIO block, through which the program drives the pin itself, and the two PIO blocks can use it too [2, 3].
