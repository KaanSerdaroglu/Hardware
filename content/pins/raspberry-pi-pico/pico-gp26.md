---
id: pico-gp26
board: raspberry-pi-pico
name: GP26
pins:
- J0.31
summary: 'RP2040 GPIO26: SPI1 SCK, UART1 CTS, I2C1 SDA, PWM5 A, or analog input 0.'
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
  quote: 26 SPI1 SCK UART1 CTS I2C1 SDA PWM5 A SIO PIO0 PIO1 USB VBUS EN
- doc: rp2040
  page: 15
  section: Table 3. GPIO bank 0 function descriptions
  quote: The SIO function (F5) must be selected for the processors to drive a GPIO
- doc: raspberry-pi-pico
  page: 20
  section: 4.2. General purpose I/O
  quote: GPIO 26-28 are able to be used either as digital GPIO or as ADC inputs
---

GP26 is the RP2040's GPIO26, wired straight out to this pin [1].

The chip connects one of its blocks to each GPIO at a time. On GPIO26 those are SPI1 SCK, UART1 CTS, I2C1 SDA or PWM5 A. The SIO block, through which the program drives the pin itself, and the two PIO blocks can use it too [2, 3].

It can also be an analog input: GPIO26 is ADC input 0, which measures the voltage on the pin [4].
