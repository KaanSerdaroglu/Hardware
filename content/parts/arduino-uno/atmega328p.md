---
id: atmega328p
board: arduino-uno
name: ATmega328P microcontroller
refdes:
  - ZU4
category: microcontroller
summary: "The microcontroller that runs your sketch: processor, memory and peripherals in one chip."
mpn: ATMEGA328P-PU
chip: atmega328p
status: draft
citations:
  - doc: atmega328p
    page: 1
    section: Features
    quote: 4/8/16/32KBytes of In-System Self-Programmable Flash program memory
  - doc: atmega328p
    page: 16
    section: Overview
    quote: a serial programmable USART, a byte-oriented 2-wire Serial Interface, an SPI serial port, a
      6-channel 10-bit ADC
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: Y2
    quote: CSTCE16M0V53-R0 16MHZ
  - doc: atmega328p
    page: 2
    section: Features
    quote: 0 - 20MHz @ 4.5 - 5.5V
  - doc: atmega328p
    page: 1
    section: Features
    quote: In-System Programming by On-chip Boot Program
  - doc: arduino-uno-rev3-schematic
    page: 1
    section: RN4, U3
    quote: M8RXD
  - doc: atmega328p
    page: 303
    section: 28.8 Serial Downloading
    quote: can be programmed using the serial SPI bus while RESET is pulled to GND
---

The ATmega328P is the chip that runs your sketch. It keeps the program in 32 KB of flash, works on variables in 2 KB of SRAM, and has 1 KB of EEPROM for values that must survive a power cut. In the datasheet these sizes are the last of each list, because one document covers four chips [1].

Around its processor sit the peripherals the rest of this lab explores: three timers, a USART for serial, an SPI port, a 2-wire (I2C) interface and a 6-channel, 10-bit analog-to-digital converter [2].

On the Uno it runs from the 5 V rail at 16 MHz, clocked by the ceramic resonator Y2 [3]. The datasheet allows up to 20 MHz between 4.5 and 5.5 V, so the board runs inside its limits [4].

A program can reach the flash in two ways. The chip can rewrite its own flash from a small boot program [5], and its serial pins are wired to the ATmega16U2, so code can arrive from USB [6]. It can also be programmed over SPI while RESET is held low, which is what the ICSP header is for [7].
