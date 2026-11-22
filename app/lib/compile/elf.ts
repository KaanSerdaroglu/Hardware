/**
 * Reads the linker's output (a 32-bit little-endian ELF file for the AVR) and turns it into what
 * the simulator loads: an Intel HEX program, as `avr-objcopy -O ihex -R .eeprom` writes it, and
 * the sketch's line table, as `avr-objdump --dwarf=decodedline` lists it.
 */

export class ElfError extends Error {}

export interface ElfSection {
  name: string;
  type: number;
  flags: number;
  /** Where the section runs (its VMA). */
  addr: number;
  /** Where the section is stored (its LMA): .data runs in RAM but is stored in flash after .text. */
  loadAddr: number;
  offset: number;
  size: number;
}

const SHT_NOBITS = 8;
const SHF_ALLOC = 2;
const PT_LOAD = 1;

export function readElf(bytes: Uint8Array): { sections: ElfSection[]; data: Uint8Array } {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (v.getUint32(0) !== 0x7f454c46) throw new ElfError('not an ELF file');
  if (bytes[4] !== 1 || bytes[5] !== 1) throw new ElfError('not a 32-bit little-endian ELF file');
  const u16 = (o: number) => v.getUint16(o, true);
  const u32 = (o: number) => v.getUint32(o, true);
  const phoff = u32(28);
  const shoff = u32(32);
  const phentsize = u16(42);
  const phnum = u16(44);
  const shentsize = u16(46);
  const shnum = u16(48);
  const shstrndx = u16(50);

  const segments = Array.from({ length: phnum }, (_, i) => {
    const at = phoff + i * phentsize;
    return {
      type: u32(at),
      offset: u32(at + 4),
      vaddr: u32(at + 8),
      paddr: u32(at + 12),
      filesz: u32(at + 16),
      memsz: u32(at + 20),
    };
  });
  const raw = Array.from({ length: shnum }, (_, i) => {
    const at = shoff + i * shentsize;
    return {
      nameOff: u32(at),
      type: u32(at + 4),
      flags: u32(at + 8),
      addr: u32(at + 12),
      offset: u32(at + 16),
      size: u32(at + 20),
    };
  });
  const names = raw[shstrndx];
  const nameAt = (off: number) => {
    let end = names!.offset + off;
    while (bytes[end] !== 0) end++;
    return new TextDecoder().decode(bytes.subarray(names!.offset + off, end));
  };
  const sections = raw.map((s) => {
    // As BFD does: a section inside a loaded segment is stored at the segment's physical
    // address plus its distance from the segment's start.
    const seg =
      s.flags & SHF_ALLOC
        ? segments.find(
            (p) =>
              p.type === PT_LOAD &&
              s.addr >= p.vaddr &&
              s.addr + s.size <= p.vaddr + Math.max(p.memsz, p.filesz) &&
              (s.type === SHT_NOBITS ||
                (s.offset >= p.offset && s.offset < p.offset + p.filesz) ||
                s.size === 0),
          )
        : undefined;
    return {
      name: names ? nameAt(s.nameOff) : '',
      type: s.type,
      flags: s.flags,
      addr: s.addr,
      loadAddr: seg ? seg.paddr + (s.addr - seg.vaddr) : s.addr,
      offset: s.offset,
      size: s.size,
    };
  });
  return { sections, data: bytes };
}

const hex2 = (n: number) => n.toString(16).toUpperCase().padStart(2, '0');

function record(type: number, address: number, data: ArrayLike<number>): string {
  let sum = data.length + (address >> 8) + (address & 0xff) + type;
  let body = '';
  for (let i = 0; i < data.length; i++) {
    sum += data[i]!;
    body += hex2(data[i]!);
  }
  return `:${hex2(data.length)}${hex2(address >> 8)}${hex2(address & 0xff)}${hex2(type)}${body}${hex2(-sum & 0xff)}\r\n`;
}

/**
 * The program as Intel HEX, the way BFD's ihex writer does it: every loaded section except
 * .eeprom, sorted by load address, in records of up to 16 bytes that start afresh at each
 * section and never cross a 64 KB boundary.
 */
export function elfToHex(bytes: Uint8Array): string {
  const { sections } = readElf(bytes);
  const loaded = sections
    .filter(
      (s) => s.flags & SHF_ALLOC && s.type !== SHT_NOBITS && s.size > 0 && s.name !== '.eeprom',
    )
    .sort((a, b) => a.loadAddr - b.loadAddr);
  let out = '';
  let segment = 0;
  for (const s of loaded) {
    let where = s.loadAddr;
    let at = s.offset;
    let left = s.size;
    while (left > 0) {
      let now = Math.min(left, 16);
      // Records stay inside one 64 KB page.
      if ((where & 0xffff) + now > 0x10000) now = 0x10000 - (where & 0xffff);
      if (where > 0xffff) {
        // Extended segment address below 1 MB, extended linear address above, as BFD writes.
        if (where > 0xfffff) {
          const page = where >>> 16;
          if (page !== segment) out += record(4, 0, [page >> 8, page & 0xff]);
          segment = page;
        } else {
          const seg = (where & 0xf0000) >> 4;
          if (seg !== segment) out += record(2, 0, [seg >> 8, seg & 0xff]);
          segment = seg;
        }
      } else if (segment !== 0) {
        out += record(2, 0, [0, 0]);
        segment = 0;
      }
      out += record(0, where & 0xffff, bytes.subarray(at, at + now));
      where += now;
      at += now;
      left -= now;
    }
  }
  return `${out}:00000001FF\r\n`;
}

/** Reads an unsigned LEB128 number; returns [value, next offset]. */
function uleb(b: Uint8Array, at: number): [number, number] {
  let result = 0;
  let shift = 0;
  for (;;) {
    const byte = b[at++]!;
    result += (byte & 0x7f) * 2 ** shift;
    shift += 7;
    if (!(byte & 0x80)) return [result, at];
  }
}
function sleb(b: Uint8Array, at: number): [number, number] {
  let result = 0;
  let shift = 0;
  let byte: number;
  do {
    byte = b[at++]!;
    result += (byte & 0x7f) * 2 ** shift;
    shift += 7;
  } while (byte & 0x80);
  if (byte & 0x40) result -= 2 ** shift;
  return [result, at];
}
const cstring = (b: Uint8Array, at: number): [string, number] => {
  let end = at;
  while (b[end] !== 0) end++;
  return [new TextDecoder().decode(b.subarray(at, end)), end + 1];
};

/**
 * [byte address, line] for every row of the DWARF line table (versions 2 to 4; other units are
 * skipped) that belongs to
 * the file called `file` (its name without folders). When several rows share an address, the
 * last one wins, as the demos' build script reads objdump's listing.
 */
export function lineTable(bytes: Uint8Array, file: string): [number, number][] {
  const { sections } = readElf(bytes);
  const sec = sections.find((s) => s.name === '.debug_line');
  if (!sec) return [];
  const b = bytes.subarray(sec.offset, sec.offset + sec.size);
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const rows = new Map<number, number>();
  let unit = 0;
  while (unit < b.length) {
    const length = v.getUint32(unit, true);
    const end = unit + 4 + length;
    const version = v.getUint16(unit + 4, true);
    // Units in other versions (DWARF 5 from prebuilt libraries) can't hold the program's own
    // file, which is compiled for DWARF 2 to 4: skip them.
    if (version < 2 || version > 4) {
      unit = end;
      continue;
    }
    const headerLength = v.getUint32(unit + 6, true);
    let p = unit + 10;
    const program = p + headerLength;
    const minInst = b[p++]!;
    if (version >= 4) p++; // maximum operations per instruction (1 on the AVR)
    const defaultIsStmt = b[p++]!;
    const lineBase = v.getInt8(p++);
    const lineRange = b[p++]!;
    const opcodeBase = b[p++]!;
    const argCounts = Array.from(b.subarray(p, p + opcodeBase - 1));
    p += opcodeBase - 1;
    while (b[p] !== 0) [, p] = cstring(b, p); // include directories
    p++;
    const files: string[] = [''];
    while (b[p] !== 0) {
      let name: string;
      [name, p] = cstring(b, p);
      [, p] = uleb(b, p);
      [, p] = uleb(b, p);
      [, p] = uleb(b, p);
      files.push(name.split('/').at(-1)!);
    }

    p = program;
    let address = 0;
    let fileIndex = 1;
    let line = 1;
    const reset = () => {
      address = 0;
      fileIndex = 1;
      line = 1;
    };
    void defaultIsStmt;
    const emit = () => {
      if (files[fileIndex] === file) rows.set(address, line);
    };
    while (p < end) {
      const op = b[p++]!;
      if (op >= opcodeBase) {
        const adj = op - opcodeBase;
        address += Math.floor(adj / lineRange) * minInst;
        line += lineBase + (adj % lineRange);
        emit();
      } else if (op === 0) {
        let len: number;
        [len, p] = uleb(b, p);
        const sub = b[p]!;
        const next = p + len;
        if (sub === 1) reset();
        else if (sub === 2) address = v.getUint32(p + 1, true);
        else if (sub === 3) {
          const [name] = cstring(b, p + 1);
          files.push(name.split('/').at(-1)!);
        }
        p = next;
      } else if (op === 1) emit();
      else if (op === 2) {
        let n: number;
        [n, p] = uleb(b, p);
        address += n * minInst;
      } else if (op === 3) {
        let n: number;
        [n, p] = sleb(b, p);
        line += n;
      } else if (op === 4) [fileIndex, p] = uleb(b, p);
      else if (op === 5) [, p] = uleb(b, p);
      else if (op === 8) address += Math.floor((255 - opcodeBase) / lineRange) * minInst;
      else if (op === 9) {
        address += v.getUint16(p, true);
        p += 2;
      } else for (let i = 0; i < argCounts[op - 1]!; i++) [, p] = uleb(b, p);
    }
    unit = end;
  }
  return [...rows].sort((a, b) => a[0] - b[0]);
}
