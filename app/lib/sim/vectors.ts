/**
 * The ATmega328P's interrupt vectors, from the datasheet's Table 12-6 (page 74): program address
 * (in words), the datasheet's source name and definition, and the chip explorer block it belongs
 * to. avr8js uses the same addresses for its interrupt flags.
 */
export type Vector = { address: number; name: string; label: string; block: string };

export const VECTORS: Vector[] = [
  { address: 0x02, name: 'INT0', label: 'External Interrupt Request 0', block: 'interrupts' },
  { address: 0x04, name: 'INT1', label: 'External Interrupt Request 1', block: 'interrupts' },
  { address: 0x06, name: 'PCINT0', label: 'Pin Change Interrupt Request 0', block: 'interrupts' },
  { address: 0x08, name: 'PCINT1', label: 'Pin Change Interrupt Request 1', block: 'interrupts' },
  { address: 0x0a, name: 'PCINT2', label: 'Pin Change Interrupt Request 2', block: 'interrupts' },
  { address: 0x0c, name: 'WDT', label: 'Watchdog Time-out Interrupt', block: 'power' },
  { address: 0x0e, name: 'TIMER2_COMPA', label: 'Timer/Counter2 Compare Match A', block: 'timer2' },
  { address: 0x10, name: 'TIMER2_COMPB', label: 'Timer/Counter2 Compare Match B', block: 'timer2' },
  { address: 0x12, name: 'TIMER2_OVF', label: 'Timer/Counter2 Overflow', block: 'timer2' },
  { address: 0x14, name: 'TIMER1_CAPT', label: 'Timer/Counter1 Capture Event', block: 'timer1' },
  { address: 0x16, name: 'TIMER1_COMPA', label: 'Timer/Counter1 Compare Match A', block: 'timer1' },
  { address: 0x18, name: 'TIMER1_COMPB', label: 'Timer/Counter1 Compare Match B', block: 'timer1' },
  { address: 0x1a, name: 'TIMER1_OVF', label: 'Timer/Counter1 Overflow', block: 'timer1' },
  { address: 0x1c, name: 'TIMER0_COMPA', label: 'Timer/Counter0 Compare Match A', block: 'timer0' },
  { address: 0x1e, name: 'TIMER0_COMPB', label: 'Timer/Counter0 Compare Match B', block: 'timer0' },
  { address: 0x20, name: 'TIMER0_OVF', label: 'Timer/Counter0 Overflow', block: 'timer0' },
  { address: 0x22, name: 'SPI_STC', label: 'SPI Serial Transfer Complete', block: 'spi' },
  { address: 0x24, name: 'USART_RX', label: 'USART Rx Complete', block: 'usart0' },
  { address: 0x26, name: 'USART_UDRE', label: 'USART, Data Register Empty', block: 'usart0' },
  { address: 0x28, name: 'USART_TX', label: 'USART, Tx Complete', block: 'usart0' },
  { address: 0x2a, name: 'ADC', label: 'ADC Conversion Complete', block: 'adc' },
  { address: 0x2c, name: 'EE_READY', label: 'EEPROM Ready', block: 'eeprom' },
  { address: 0x2e, name: 'ANALOG_COMP', label: 'Analog Comparator', block: 'comparator' },
  { address: 0x30, name: 'TWI', label: '2-wire Serial Interface', block: 'twi' },
  { address: 0x32, name: 'SPM_Ready', label: 'Store Program Memory Ready', block: 'flash' },
];

export const vectorByAddress = new Map(VECTORS.map((v) => [v.address, v]));
export const vectorByName = new Map(VECTORS.map((v) => [v.name, v]));

/** The datasheet page the vector table is on, cited wherever events are listed. */
export const VECTOR_TABLE_CITATION = {
  doc: 'atmega328p',
  page: 74,
  section: 'Table 12-6 Reset and Interrupt Vectors',
  quote: 'Reset and Interrupt Vectors in ATmega328 and ATmega328P',
} as const;
