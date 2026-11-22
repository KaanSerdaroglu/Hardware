---
id: pico-gp28
board: raspberry-pi-pico
name: GP28
pins:
- J0.34
summary: 'RP2040 GPIO28: SPI1 RX, UART0 TX, I2C0 SDA, PWM6 A, or analog input 2.'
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
  quote: 28 SPI1 RX UART0 TX I2C0 SDA PWM6 A SIO PIO0 PIO1 USB VBUS DET
- doc: rp2040
  page: 15
  section: Table 3. GPIO bank 0 function descriptions
  quote: The SIO function (F5) must be selected for the processors to drive a GPIO
- doc: raspberry-pi-pico
  page: 20
  section: 4.2. General purpose I/O
  quote: GPIO 26-28 are able to be used either as digital GPIO or as ADC inputs
---

GP28 is the RP2040's GPIO28, wired straight out to this pin [1].

The chip connects one of its blocks to each GPIO at a time. On GPIO28 those are SPI1 RX, UART0 TX, I2C0 SDA or PWM6 A. The SIO block, through which the program drives the pin itself, and the two PIO blocks can use it too [2, 3].

It can also be an analog input: GPIO28 is ADC input 2, which measures the voltage on the pin [4].
