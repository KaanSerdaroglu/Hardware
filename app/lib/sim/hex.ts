/**
 * Intel HEX, the text format avr-gcc and the Arduino IDE write compiled programs in. Each line is
 * ":" + byte count + address + record type + data + checksum, all in hex.
 */

export class HexError extends Error {}

/**
 * Loads an Intel HEX program into a flash image of `flashBytes` bytes that starts at address
 * `base` (0 on the Uno; 0x10000000 on the Pico, where flash appears in the address space).
 */
export function parseHex(text: string, flashBytes = 32 * 1024, base0 = 0): Uint8Array {
  const flash = new Uint8Array(flashBytes);
  let base = 0;
  let sawEnd = false;
  const lines = text.split(/\r?\n/);
  lines.forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    if (sawEnd) throw new HexError(`line ${i + 1}: data after the end-of-file record`);
    if (!/^:([0-9A-Fa-f]{2})+$/.test(line))
      throw new HexError(`line ${i + 1}: not an Intel HEX record`);
    const bytes = line
      .slice(1)
      .match(/../g)!
      .map((b) => parseInt(b, 16));
    const [count = 0, hi = 0, lo = 0, type = 0] = bytes;
    if (bytes.length !== count + 5) throw new HexError(`line ${i + 1}: wrong length`);
    const sum = bytes.reduce((a, b) => (a + b) & 0xff, 0);
    if (sum !== 0) throw new HexError(`line ${i + 1}: checksum does not match`);
    const data = bytes.slice(4, 4 + count);
    switch (type) {
      case 0x00: {
        const at = base + ((hi << 8) | lo) - base0;
        if (at < 0) throw new HexError(`line ${i + 1}: data below the start of flash`);
        if (at + count > flash.length)
          throw new HexError(
            `line ${i + 1}: program does not fit in ${flash.length} bytes of flash`,
          );
        flash.set(data, at);
        break;
      }
      case 0x01:
        sawEnd = true;
        break;
      case 0x02: // extended segment address
        base = ((data[0]! << 8) | data[1]!) << 4;
        break;
      case 0x04: // extended linear address
        base = ((data[0]! << 8) | data[1]!) << 16;
        break;
      case 0x03:
      case 0x05: // start addresses; the AVR always starts at 0
        break;
      default:
        throw new HexError(`line ${i + 1}: unknown record type ${type}`);
    }
  });
  if (!sawEnd) throw new HexError('the file has no end-of-file record');
  return flash;
}

/** Number of data bytes in a HEX file (the program's size in flash). */
export function hexDataBytes(text: string): number {
  let total = 0;
  for (const line of text.split(/\r?\n/)) {
    const m = /^:([0-9A-Fa-f]{2})[0-9A-Fa-f]{4}00/.exec(line.trim());
    if (m) total += parseInt(m[1]!, 16);
  }
  return total;
}
