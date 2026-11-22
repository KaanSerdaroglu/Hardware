---
id: pico-gp27
board: raspberry-pi-pico
name: GP27
pins:
- J0.32
summary: 'RP2040 GPIO27: SPI1 TX, UART1 RTS, I2C1 SCL, PWM5 B, or analog input 1.'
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
  quote: 27 SPI1 TX UART1 RTS I2C1 SCL PWM5 B SIO PIO0 PIO1 USB OVCUR DET
- doc: rp2040
  page: 15
  section: Table 3. GPIO bank 0 function descriptions
  quote: The SIO function (F5) must be selected for the processors to drive a GPIO
- doc: raspberry-pi-pico
  page: 20
  section: 4.2. General purpose I/O
  quote: GPIO 26-28 are able to be used either as digital GPIO or as ADC inputs
---

GP27 is the RP2040's GPIO27, wired straight out to this pin [1].

The chip connects one of its blocks to each GPIO at a time. On GPIO27 those are SPI1 TX, UART1 RTS, I2C1 SCL or PWM5 B. The SIO block, through which the program drives the pin itself, and the two PIO blocks can use it too [2, 3].

It can also be an analog input: GPIO27 is ADC input 1, which measures the voltage on the pin [4].
