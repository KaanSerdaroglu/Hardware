---
id: pico-gp21
board: raspberry-pi-pico
name: GP21
pins:
- J0.27
summary: 'RP2040 GPIO21: SPI0 CSn, UART1 RX, I2C0 SCL, PWM2 B, CLOCK GPOUT0.'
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
  quote: 21 SPI0 CSn UART1 RX I2C0 SCL PWM2 B SIO PIO0 PIO1 CLOCK GPOUT0 USB OVCUR DET
- doc: rp2040
  page: 15
  section: Table 3. GPIO bank 0 function descriptions
  quote: The SIO function (F5) must be selected for the processors to drive a GPIO
---

GP21 is the RP2040's GPIO21, wired straight out to this pin [1].

The chip connects one of its blocks to each GPIO at a time. On GPIO21 those are SPI0 CSn, UART1 RX, I2C0 SCL, PWM2 B or CLOCK GPOUT0. The SIO block, through which the program drives the pin itself, and the two PIO blocks can use it too [2, 3].
