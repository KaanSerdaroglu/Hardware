import type { CPU } from 'avr8js';

/** A small validity fence, not a second CPU. It permits defined operations and ISR save/restore
 * of a partially unknown port byte. Unsupported consumption stops before executing. This keeps
 * the real interrupt schedule intact instead of making a read+mask artificially atomic. */
export class InputValidity {
  private registers = new Map<number, number>();
  private memory = new Map<number, number>();
  mark(register: number, bits: number) {
    if (bits) this.registers.set(register, bits);
    else this.registers.delete(register);
  }
  before(cpu: CPU): boolean {
    if (!this.registers.size && !this.memory.size) return true;
    const op = cpu.progMem[cpu.pc]!,
      rd = (op >> 4) & 31;
    const rr = (op & 15) | ((op >> 5) & 16);
    const unknown = (r: number) => this.registers.get(r) ?? 0;
    const store = (address: number, bits: number) => {
      if (bits) this.memory.set(address, bits);
      else this.memory.delete(address);
    };
    if ((op & 0xfe0f) === 0x920f) {
      store(cpu.SP, unknown(rd));
      return true;
    } // PUSH
    if ((op & 0xfe0f) === 0x900f) {
      // POP
      this.mark(rd, this.memory.get(cpu.SP + 1) ?? 0);
      this.memory.delete(cpu.SP + 1);
      return true;
    }
    if ((op & 0xf800) === 0xb000) {
      this.mark(rd, 0);
      return true;
    } // IN; PIN hook may mark it again
    if ((op & 0xf800) === 0xb800) return !unknown(rd); // OUT
    if ((op & 0xf000) === 0xe000) {
      this.mark(16 + ((op >> 4) & 15), 0);
      return true;
    }
    if ((op & 0xfe0f) === 0x9000) {
      // LDS
      this.mark(rd, this.memory.get(cpu.progMem[cpu.pc + 1]!) ?? 0);
      return true;
    }
    if ((op & 0xfe0f) === 0x9200) {
      // STS
      const address = cpu.progMem[cpu.pc + 1]!;
      if (address < 0x100 && unknown(rd)) return false;
      store(address, unknown(rd));
      return true;
    }
    const family = op & 0xfc00;
    if ((op & 0xff00) === 0x0100) {
      // MOVW
      const destination = ((op >> 4) & 15) * 2,
        source = (op & 15) * 2;
      this.mark(destination, unknown(source));
      this.mark(destination + 1, unknown(source + 1));
      return true;
    }
    if (family === 0x2c00) {
      this.mark(rd, unknown(rr));
      return true;
    } // MOV
    if (family === 0x2400 && rd === rr) {
      this.mark(rd, 0);
      return true;
    } // CLR
    if (family === 0x2000) {
      // AND: accept only if every result bit (and therefore SREG) is defined
      const bits =
        (unknown(rd) & (cpu.data[rr]! | unknown(rr))) |
        (unknown(rr) & (cpu.data[rd]! | unknown(rd)));
      if (bits) return false;
      this.mark(rd, 0);
      return true;
    }
    if (
      [0x0400, 0x0800, 0x0c00, 0x1000, 0x1400, 0x1800, 0x1c00, 0x2400, 0x2800, 0x9c00].includes(
        family,
      )
    )
      return !unknown(rd) && !unknown(rr);
    const immediate = op & 0xf000,
      high = 16 + ((op >> 4) & 15),
      value = (op & 15) | ((op >> 4) & 0xf0);
    if (immediate === 0x7000 || immediate === 0x6000) {
      const bits = unknown(high) & (immediate === 0x7000 ? value : ~value);
      if (bits) return false;
      this.mark(high, 0);
      return true;
    }
    if ([0x3000, 0x4000, 0x5000].includes(immediate)) return !unknown(high);
    if ((op & 0xff00) === 0x9600 || (op & 0xff00) === 0x9700) {
      const pair = 24 + ((op >> 3) & 6);
      return !unknown(pair) && !unknown(pair + 1);
    }
    if ([0x9400, 0x9401, 0x9402, 0x9403, 0x9405, 0x9406, 0x9407, 0x940a].includes(op & 0xfe0f))
      return !unknown(rd);
    // Branches use already-defined SREG. Calls store only a defined PC on the stack.
    if (
      [0xc000, 0xd000].includes(immediate) ||
      [0xf000, 0xf400].includes(family) ||
      [0x940c, 0x940e].includes(op & 0xfe0e) ||
      [0x9508, 0x9518, 0x0000].includes(op) ||
      (op & 0xff0f) === 0x9408
    )
      return true;
    // Other instructions may inspect an unknown register/memory bit. Stop rather than guess.
    return false;
  }
}
