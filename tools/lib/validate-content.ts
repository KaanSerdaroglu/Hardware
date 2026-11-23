import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import type { z } from 'zod';
import { chipPinShortName, isPortPin } from '../../app/lib/chipPins';
import { ElectricalProfilesSchema } from '../../app/schemas/circuitElectrical';
import { citesIn, paragraphsOf } from '../../app/lib/citations';
import { parseFrontmatter } from '../../app/lib/frontmatter';
import {
  BoardGeometrySchema,
  BoardPartsSchema,
  ChipModelSchema,
  DatasheetRegistrySchema,
  AskManifestSchema,
  AskTestQuestionsSchema,
  PartCardMetaSchema,
  PinCardMetaSchema,
  SketchManifestSchema,
  SketchMetaSchema,
  TourSchema,
  LogicStarterSchema,
  LogicMessagesSchema,
  LogicLessonSchema,
  type BoardParts,
  type BoardGeometry,
  type ChipModel,
  type ChipRegister,
  type AnyCitation,
  type Citation,
  CodeSourceSchema,
  isCodeCitation,
  type DatasheetRegistry,
  type PartCardMeta,
  type Tour,
  PicoSketchManifestSchema,
  PicoSketchMetaSchema,
} from '../../app/schemas';
import { keep } from '../../app/lib/quoteMatch';
import { vectorByName } from '../../app/lib/sim/vectors';
import { MESSAGE_IDS } from '../../app/lib/logic/diagnose';
import { CircuitLessonSchema } from '../../app/schemas/circuitLesson';
import {
  EXAMPLES,
  electricalExample,
  type Example,
} from '../../app/lib/circuit/electrical/examples';
import { quoteOnPage, type DatasheetText } from './datasheet-text';

export type ContentReport = {
  errors: string[];
  counts: {
    datasheets: number;
    boards: number;
    parts: number;
    pins: number;
    chips: number;
    lessons: number;
    circuitLessons: number;
    logicStarters: number;
    logicLessons: number;
    askQuestions: number;
    sketches: number;
  };
};

export type ValidateOptions = {
  /**
   * Extracted page text of a datasheet (see tools/extract-datasheets.ts). When given, every
   * citation quote must appear on its cited page. Datasheets without text are not checked.
   */
  textOf?: (docId: string) => DatasheetText | undefined;
};

function listFiles(dir: string, ext: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...listFiles(full, ext));
    else if (name.endsWith(ext) && !name.startsWith('_')) out.push(full);
  }
  return out.sort();
}

function formatIssues(file: string, error: z.ZodError): string[] {
  return error.issues.map((i) => `${file}: ${i.path.join('.') || '(root)'}: ${i.message}`);
}

/**
 * Compares an 8-bit register with the bit table printed on its cited datasheet page: the name
 * line (e.g. "0x24 (0x44) COM0A1 COM0A0 COM0B1 COM0B0 – – WGM01 WGM00 TCCR0A") and, under it,
 * the "Read/Write" and "Initial Value" rows. Returns the problems found; none when the page has
 * no table line for the register (16-bit pairs and the USART's generic "UCSRnA" tables are not
 * compared).
 */
export function checkBitTable(reg: ChipRegister, page: string): string[] {
  if (reg.size !== 8) return [];
  const lines = page.split('\n');
  const at = lines.findIndex(
    (l) => l.includes(`(${reg.address})`) && l.trim().endsWith(` ${reg.name}`),
  );
  if (at < 0) return [];
  const cells = lines[at]!.trim()
    .split(/\s+/)
    .filter((t) => !/^(0x[0-9A-F]+|\(0x[0-9A-F]+\))$/.test(t))
    .slice(0, -1)
    .map((t) => t.replace(/\(\d\)$/, ''));
  const row = (label: string) => {
    const line = lines.slice(at + 1, at + 4).find((l) => l.startsWith(label));
    const toks = line?.slice(label.length).trim().split(/\s+/) ?? [];
    return toks.length === 8 ? toks : undefined;
  };
  const access = row('Read/Write');
  const reset = row('Initial Value');
  const problems: string[] = [];
  for (const f of reg.bits) {
    // Multi-bit fields such as TCNT0[7:0] or "MSB … LSB" fill one cell; compare names of full rows only.
    if (f.width === 1 && cells.length === 8) {
      const printed = cells[7 - f.bit];
      const expected = f.reserved ? '–' : f.name;
      if (printed !== expected)
        problems.push(
          `bit ${f.bit} is "${expected ?? ''}" here but "${printed ?? ''}" in the datasheet`,
        );
    }
    for (let i = 0; i < f.width; i++) {
      const bit = f.bit + f.width - 1 - i;
      const a = access?.[7 - bit];
      const wanted = a === 'R/W' ? 'RW' : a;
      if (a && wanted !== f.access)
        problems.push(`bit ${bit} is ${f.access} here but ${a} in the datasheet`);
      const r = reset?.[7 - bit];
      const ours = f.reset[i];
      const theirs = r === 'N/A' || r === 'X' ? 'x' : r;
      if (theirs && ours !== '?' && /^[01x]$/.test(theirs) && ours !== theirs)
        problems.push(`bit ${bit} resets to ${ours} here but ${r} in the datasheet`);
    }
  }
  return problems;
}

/**
 * Checks a 32-bit register against its table in an RP2040-style datasheet ("Bits Description Type
 * Reset", one row per field, most significant first): the same bit ranges, the same names (instance
 * numbers aside: CH4_TOP matches the table of CH0_TOP… CH7_TOP), access and reset value. The table
 * is the first one after the register's first citation quote, on its page or the next.
 */
export function checkWideBitTable(reg: ChipRegister, text: string): string[] {
  if (reg.size !== 32) return [];
  const quote = reg.citations[0]?.quote;
  const from = quote ? text.indexOf(quote) : -1;
  if (from < 0) return [`${reg.name}: its first citation's quote must lead to its bit table`];
  const lines = text.slice(from).split('\n');
  const head = lines.findIndex((l) => l.trim() === 'Bits Description Type Reset');
  if (head < 0) return [`${reg.name}: no bit table after "${quote}"`];
  type Row = { hi: number; lo: number; name: string | null; type: string; reset: string };
  const rows: Row[] = [];
  let open: Omit<Row, 'type' | 'reset'> | null = null;
  const typeReset = /\s(RW|RO|WO|SC|WC|RF|WF|-)\s+(0x[0-9a-fA-F]+|-)$/;
  for (const raw of lines.slice(head + 1)) {
    const line = raw.trim();
    if (/^Table \d+\.|Registers?$|^Offset 0x/.test(line) && !open) break;
    const m = /^(\d+)(?::(\d+))? (.*)$/.exec(line);
    const last = rows.at(-1);
    // Rows are contiguous from bit 31 down, which tells them apart from value lists (0 NORMAL …).
    if (!open && m && Number(m[1]) === (last ? last.lo - 1 : 31)) {
      const name = /^Reserved\b/.test(m[3]!)
        ? 'Reserved'
        : (/^([A-Z][A-Z0-9_]*)(:|\s|$)/.exec(m[3]!)?.[1] ?? null);
      open = { hi: Number(m[1]), lo: Number(m[2] ?? m[1]), name };
    }
    const t = typeReset.exec(` ${line}`);
    if (open && t) {
      rows.push({ ...open, type: t[1]!, reset: t[2]! });
      open = null;
      if (rows.at(-1)!.lo === 0) break;
    }
  }
  const problems: string[] = [];
  const norm = (n: string | null | undefined) => (n ?? '').replace(/\d+/g, '#');
  const fields = [...reg.bits].sort((a, b) => b.bit - a.bit);
  if (rows.length !== fields.length)
    problems.push(
      `${reg.name}: ${fields.length} fields here, ${rows.length} rows in the datasheet table`,
    );
  fields.forEach((f, i) => {
    const row = rows[i];
    if (!row) return;
    const hi = f.bit + f.width - 1;
    const where = `${reg.name} bits ${hi}:${f.bit}`;
    if (row.hi !== hi || row.lo !== f.bit)
      problems.push(`${where}: the table has ${row.hi}:${row.lo}`);
    if (!!f.reserved !== (row.name === 'Reserved'))
      problems.push(`${where}: reserved ${!!f.reserved} here, "${row.name ?? ''}" in the table`);
    else if (!f.reserved && row.name && norm(row.name) !== norm(f.name))
      problems.push(`${where}: named ${f.name} here, ${row.name} in the table`);
    const access: Record<string, string[]> = {
      RW: ['RW'],
      RO: ['R'],
      WO: ['W'],
      SC: ['W', 'RW'],
      WC: ['RW', 'W'],
    };
    if (row.type !== '-' && !(access[row.type] ?? []).includes(f.access))
      problems.push(`${where}: access ${f.access} here, ${row.type} in the table`);
    if (
      row.reset !== '-' &&
      /^[01]+$/.test(f.reset) &&
      parseInt(f.reset, 2) !== parseInt(row.reset, 16)
    )
      problems.push(`${where}: resets to ${f.reset} here, ${row.reset} in the table`);
  });
  return problems;
}

/**
 * Validates every content file under `root` (normally ./content) against the schemas,
 * then checks that the files agree with each other: citations point at real datasheet
 * pages, parts point at real chips, lessons point at real parts and blocks.
 */
export function validateContent(root: string, options: ValidateOptions = {}): ContentReport {
  const errors: string[] = [];
  const rel = (p: string) => relative(root, p) || p;

  // Datasheet registry
  let registry: DatasheetRegistry = [];
  const registryPath = join(root, 'datasheets', 'registry.json');
  if (existsSync(registryPath)) {
    try {
      const parsed = DatasheetRegistrySchema.safeParse(
        JSON.parse(readFileSync(registryPath, 'utf8')),
      );
      if (parsed.success) registry = parsed.data;
      else errors.push(...formatIssues(rel(registryPath), parsed.error));
    } catch (e) {
      errors.push(`${rel(registryPath)}: ${(e as Error).message}`);
    }
  }
  const docs = new Map(registry.map((d) => [d.id, d]));

  const checkCitations = (file: string, where: string, citations: Citation[]) => {
    citations.forEach((c, i) => {
      const doc = docs.get(c.doc);
      if (!doc) errors.push(`${file}: ${where}citations.${i}: unknown datasheet "${c.doc}"`);
      else if (c.page > doc.pages)
        errors.push(
          `${file}: ${where}citations.${i}: page ${c.page} is past the end of "${c.doc}" (${doc.pages} pages)`,
        );
      else if (c.quote) {
        const text = textOf(c.doc);
        if (text && !quoteOnPage(text, c.page, c.quote))
          errors.push(
            `${file}: ${where}citations.${i}: quote not found on page ${c.page} of "${c.doc}": "${c.quote}"`,
          );
      }
    });
  };
  // Code sources (Arduino's core), and their files on disk when installed.
  const codeSourcesPath = join(root, 'code-sources.json');
  const codeSources = new Map<string, z.infer<typeof CodeSourceSchema>>();
  if (existsSync(codeSourcesPath)) {
    const parsed = CodeSourceSchema.array().safeParse(
      JSON.parse(readFileSync(codeSourcesPath, 'utf8')),
    );
    if (parsed.success) for (const c of parsed.data) codeSources.set(c.id, c);
    else errors.push(...formatIssues('code-sources.json', parsed.error));
  }
  /** Datasheet pages and source lines alike. */
  const checkAnyCitations = (file: string, where: string, citations: AnyCitation[]) => {
    const pages: Citation[] = [];
    citations.forEach((c, i) => {
      if (!isCodeCitation(c)) return pages.push(c);
      const at = `${file}: ${where}citations.${i}`;
      const source = codeSources.get(c.source);
      if (!source) return errors.push(`${at}: unknown code source "${c.source}"`);
      if (c.lines[1] < c.lines[0]) return errors.push(`${at}: lines run backwards`);
      const dir = join(root, '..', source.local);
      if (!existsSync(dir)) return; // not installed here: nothing to compare with
      const path = join(dir, c.file);
      if (!existsSync(path))
        return errors.push(`${at}: ${c.file} is not in ${source.title} ${source.version}`);
      const lines = readFileSync(path, 'utf8').split('\n');
      if (c.lines[1] > lines.length)
        return errors.push(`${at}: ${c.file} has only ${lines.length} lines`);
      if (
        c.quote &&
        !keep(lines.slice(c.lines[0] - 1, c.lines[1]).join(' ')).includes(keep(c.quote))
      )
        errors.push(
          `${at}: quote not found in ${c.file} lines ${c.lines[0]}-${c.lines[1]}: "${c.quote}"`,
        );
    });
    checkCitations(file, where, pages);
  };
  const textCache = new Map<string, DatasheetText | undefined>();
  const textOf = (id: string) => {
    if (!options.textOf) return undefined;
    if (!textCache.has(id)) textCache.set(id, options.textOf(id));
    return textCache.get(id);
  };

  /** Every paragraph of a card body cites, and every citation is used. */
  const checkBody = (file: string, body: string, citationCount: number) => {
    const used = new Set<number>();
    paragraphsOf(body).forEach((para, i) => {
      const cites = citesIn(para);
      if (!cites.length)
        errors.push(`${file}: paragraph ${i + 1} has no citation marker such as [1]`);
      for (const n of cites) {
        if (n < 1 || n > citationCount)
          errors.push(
            `${file}: paragraph ${i + 1} cites [${n}], but there are ${citationCount} citations`,
          );
        used.add(n);
      }
    });
    for (let n = 1; n <= citationCount; n++)
      if (!used.has(n)) errors.push(`${file}: citation [${n}] is never used in the text`);
  };

  // Chips
  const chips = new Map<string, ChipModel>();
  for (const file of listFiles(join(root, 'chips'), '.json')) {
    try {
      const parsed = ChipModelSchema.safeParse(JSON.parse(readFileSync(file, 'utf8')));
      if (!parsed.success) {
        errors.push(...formatIssues(rel(file), parsed.error));
        continue;
      }
      const chip = parsed.data;
      if (basename(file, '.json') !== chip.id)
        errors.push(`${rel(file)}: file name must match id "${chip.id}"`);
      if (!docs.has(chip.datasheet))
        errors.push(`${rel(file)}: unknown datasheet "${chip.datasheet}"`);
      checkCitations(rel(file), 'pinout.', [chip.pinout]);
      chip.blocks.forEach((b, i) => {
        checkCitations(rel(file), `blocks.${i}.`, b.citations);
        checkBody(`${rel(file)}: block ${b.id}`, b.body, b.citations.length);
        checkCitations(rel(file), `blocks.${i}.inDepth.`, b.inDepth.citations);
        checkBody(
          `${rel(file)}: block ${b.id} (in depth)`,
          b.inDepth.body,
          b.inDepth.citations.length,
        );
      });
      chip.registers.forEach((r, i) => {
        checkCitations(rel(file), `registers.${i}.`, r.citations);
        checkCitations(rel(file), `registers.${i}.inDepth.`, r.inDepth.citations ?? []);
        r.bits.forEach((f, j) =>
          checkCitations(
            rel(file),
            `registers.${i}.bits.${j}.settings.`,
            (f.settings ?? []).map((t) => t.citation),
          ),
        );
        const text = textOf(r.citations[0]!.doc);
        if (text) {
          const at = r.citations[0]!.page - 1;
          for (const problem of checkBitTable(r, text.pages[at] ?? ''))
            errors.push(`${rel(file)}: register ${r.name}: ${problem}`);
          // Wide tables can run onto the next page.
          const both = `${text.pages[at] ?? ''}\n${text.pages[at + 1] ?? ''}`;
          for (const problem of checkWideBitTable(r, both))
            errors.push(`${rel(file)}: register ${r.name}: ${problem}`);
        }
      });
      chips.set(chip.id, chip);
    } catch (e) {
      errors.push(`${rel(file)}: ${(e as Error).message}`);
    }
  }

  // Boards: generated geometry + hand-written part groups
  const boards = new Map<string, BoardParts>();
  const geometries = new Map<string, BoardGeometry>();
  const boardsDir = join(root, 'boards');
  if (existsSync(boardsDir)) {
    for (const id of readdirSync(boardsDir).filter((n) =>
      statSync(join(boardsDir, n)).isDirectory(),
    )) {
      const geomPath = join(boardsDir, id, 'board.json');
      const partsPath = join(boardsDir, id, 'parts.json');
      if (!existsSync(geomPath) || !existsSync(partsPath)) {
        errors.push(`boards/${id}: needs both board.json and parts.json`);
        continue;
      }
      try {
        const geom = BoardGeometrySchema.safeParse(JSON.parse(readFileSync(geomPath, 'utf8')));
        const groups = BoardPartsSchema.safeParse(JSON.parse(readFileSync(partsPath, 'utf8')));
        if (!geom.success) errors.push(...formatIssues(rel(geomPath), geom.error));
        if (!groups.success) errors.push(...formatIssues(rel(partsPath), groups.error));
        if (!geom.success || !groups.success) continue;
        if (groups.data.board !== id || geom.data.id !== id)
          errors.push(`boards/${id}: board ids must match the folder name`);
        const known = new Set(geom.data.parts.map((p) => p.refdes));
        const owner = new Map<string, string>();
        const groupIds = new Set<string>();
        for (const g of groups.data.groups) {
          if (groupIds.has(g.id)) errors.push(`${rel(partsPath)}: duplicate group id "${g.id}"`);
          groupIds.add(g.id);
          for (const r of g.refdes) {
            if (!known.has(r))
              errors.push(`${rel(partsPath)}: ${g.id}: "${r}" is not on the board`);
            if (owner.has(r))
              errors.push(`${rel(partsPath)}: "${r}" is in both ${owner.get(r)} and ${g.id}`);
            owner.set(r, g.id);
          }
        }
        for (const r of known)
          if (!owner.has(r)) errors.push(`${rel(partsPath)}: part "${r}" is not in any group`);
        boards.set(id, groups.data);
        geometries.set(id, geom.data);
      } catch (e) {
        errors.push(`boards/${id}: ${(e as Error).message}`);
      }
    }
  }

  // Part cards
  const parts = new Map<string, PartCardMeta>();
  for (const file of listFiles(join(root, 'parts'), '.md')) {
    try {
      const { data, body } = parseFrontmatter(readFileSync(file, 'utf8'));
      const parsed = PartCardMetaSchema.safeParse(data);
      if (!parsed.success) {
        errors.push(...formatIssues(rel(file), parsed.error));
        continue;
      }
      const part = parsed.data;
      if (basename(file, '.md') !== part.id)
        errors.push(`${rel(file)}: file name must match id "${part.id}"`);
      if (basename(join(file, '..')) !== part.board)
        errors.push(`${rel(file)}: must live in content/parts/${part.board}/`);
      if (!body) errors.push(`${rel(file)}: card body is empty`);
      else checkBody(rel(file), body, part.citations.length);
      if (part.chip && !chips.has(part.chip))
        errors.push(`${rel(file)}: unknown chip "${part.chip}"`);
      // The chip model's pins must agree with the pin names in the board's CAD file.
      const chip = part.chip ? chips.get(part.chip) : undefined;
      const cadPins = geometries.get(part.board)?.pinNames[part.refdes[0]!];
      if (chip && cadPins) {
        const byNumber = new Map(chip.pins.map((p) => [p.number, p]));
        for (const [pad, raw] of Object.entries(cadPins)) {
          const pin = byNumber.get(Number(pad));
          const cad = chipPinShortName(raw);
          if (!pin) {
            errors.push(`${rel(file)}: chip ${chip.id} has no pin ${pad} (${raw} in the CAD file)`);
            continue;
          }
          const agrees =
            pin.name === cad ||
            pin.functions.includes(cad) ||
            (!isPortPin(pin.name) && !isPortPin(cad));
          if (!agrees)
            errors.push(
              `${rel(file)}: pin ${pad} is ${pin.name} in chip ${chip.id} but ${raw} in the CAD file`,
            );
        }
      }
      if (parts.has(part.id)) errors.push(`${rel(file)}: duplicate part id "${part.id}"`);
      checkCitations(rel(file), '', part.citations);
      const group = boards.get(part.board)?.groups.find((g) => g.id === part.id);
      if (boards.has(part.board) && !group)
        errors.push(`${rel(file)}: no group "${part.id}" in boards/${part.board}/parts.json`);
      if (group && [...group.refdes].sort().join() !== [...part.refdes].sort().join())
        errors.push(
          `${rel(file)}: refdes must match the group in parts.json (${group.refdes.join(', ')})`,
        );
      parts.set(part.id, part);
    } catch (e) {
      errors.push(`${rel(file)}: ${(e as Error).message}`);
    }
  }

  // Pin cards: every header pin of a board is explained by exactly one card
  let pinCards = 0;
  const pinsDir = join(root, 'pins');
  const pinOwner = new Map<string, string>();
  for (const file of listFiles(pinsDir, '.md')) {
    try {
      const { data, body } = parseFrontmatter(readFileSync(file, 'utf8'));
      const parsed = PinCardMetaSchema.safeParse(data);
      if (!parsed.success) {
        errors.push(...formatIssues(rel(file), parsed.error));
        continue;
      }
      const card = parsed.data;
      pinCards++;
      if (basename(file, '.md') !== card.id)
        errors.push(`${rel(file)}: file name must match id "${card.id}"`);
      if (basename(join(file, '..')) !== card.board)
        errors.push(`${rel(file)}: must live in content/pins/${card.board}/`);
      if (!body) errors.push(`${rel(file)}: card body is empty`);
      else checkBody(rel(file), body, card.citations.length);
      checkCitations(rel(file), '', card.citations);
      const headers = boards.get(card.board)?.headers;
      if (!headers) errors.push(`${rel(file)}: unknown board "${card.board}"`);
      for (const pin of card.pins) {
        const [refdes = '', pad = ''] = pin.split('.');
        const key = `${card.board}/${pin}`;
        if (headers && !headers[refdes]?.[Number(pad) - 1])
          errors.push(`${rel(file)}: "${pin}" is not a header pin of ${card.board}`);
        if (pinOwner.has(key))
          errors.push(`${rel(file)}: "${pin}" is also explained by ${pinOwner.get(key)}`);
        pinOwner.set(key, card.id);
      }
    } catch (e) {
      errors.push(`${rel(file)}: ${(e as Error).message}`);
    }
  }
  // Boards that have pin cards must have one for every header pin.
  for (const board of new Set([...pinOwner.keys()].map((k) => k.split('/')[0]!))) {
    for (const [refdes, labels] of Object.entries(boards.get(board)?.headers ?? {}))
      labels.forEach((label, i) => {
        if (!pinOwner.has(`${board}/${refdes}.${i + 1}`))
          errors.push(`pins/${board}: no card explains ${refdes}.${i + 1} (${label})`);
      });
  }

  // Demo sketches: hand-written meta.json and source, plus the built .hex and its manifest
  let sketchCount = 0;
  const sketchDir = join(root, 'sketches');
  const sketchIds = existsSync(sketchDir)
    ? readdirSync(sketchDir).filter((n) => statSync(join(sketchDir, n)).isDirectory())
    : [];
  const manifestFile = join(sketchDir, 'manifest.json');
  let sketchManifest: z.infer<typeof SketchManifestSchema> | undefined;
  if (sketchIds.length) {
    if (!existsSync(manifestFile))
      errors.push('sketches/manifest.json is missing: run npm run build:sketches');
    else {
      const parsed = SketchManifestSchema.safeParse(JSON.parse(readFileSync(manifestFile, 'utf8')));
      if (parsed.success) sketchManifest = parsed.data;
      else errors.push(...formatIssues('sketches/manifest.json', parsed.error));
    }
  }
  const boardPinLabels = new Set(
    [...boards.values()].flatMap((b) => Object.values(b.headers ?? {}).flat()),
  );
  for (const id of sketchIds) {
    const where = `sketches/${id}`;
    const metaFile = join(sketchDir, id, 'meta.json');
    const source = join(sketchDir, id, `${id}.ino`);
    if (!existsSync(metaFile) || !existsSync(source)) {
      errors.push(`${where}: needs meta.json and ${id}.ino`);
      continue;
    }
    const parsed = SketchMetaSchema.safeParse(JSON.parse(readFileSync(metaFile, 'utf8')));
    if (!parsed.success) {
      errors.push(...formatIssues(`${where}/meta.json`, parsed.error));
      continue;
    }
    const meta = parsed.data;
    sketchCount++;
    if (meta.id !== id) errors.push(`${where}/meta.json: id must be "${id}"`);
    checkAnyCitations(`${where}/meta.json`, '', meta.citations);
    for (const part of meta.parts)
      if (boardPinLabels.size && !boardPinLabels.has(part.pin))
        errors.push(`${where}/meta.json: no header pin "${part.pin}" on the board`);
    const build = sketchManifest?.sketches.find((s) => s.id === id);
    if (sketchManifest && !build)
      errors.push(`${where}: not built yet; run npm run build:sketches`);
    if (build) {
      const hash = (data: Buffer) => createHash('sha256').update(data).digest('hex');
      if (build.sourceSha256 !== hash(readFileSync(source)))
        errors.push(`${where}: ${id}.ino changed since it was built; run npm run build:sketches`);
      const hexFile = join(root, '..', 'public', build.hex);
      if (!existsSync(hexFile)) errors.push(`${where}: ${build.hex} is missing from public/`);
      else if (hash(readFileSync(hexFile)) !== build.sha256)
        errors.push(`${where}: public/${build.hex} does not match the manifest`);
    }
  }

  // Lessons (guided tours)
  const blockIds = new Set([...chips.values()].flatMap((c) => c.blocks.map((b) => b.id)));
  const registerIds = new Set([...chips.values()].flatMap((c) => c.registers.map((r) => r.id)));
  let lessons = 0;
  for (const file of listFiles(join(root, 'lessons'), '.json')) {
    try {
      const parsed = TourSchema.safeParse(JSON.parse(readFileSync(file, 'utf8')));
      if (!parsed.success) {
        errors.push(...formatIssues(rel(file), parsed.error));
        continue;
      }
      const tour: Tour = parsed.data;
      lessons++;
      if (basename(file, '.json') !== tour.id)
        errors.push(`${rel(file)}: file name must match id "${tour.id}"`);
      const where = rel(file);
      // The board's demos: the Uno's in sketches/, the Pico's in pico/sketches/.
      const pico = tour.board === 'raspberry-pi-pico';
      const picoManifestPath = join(root, 'pico', 'sketches', 'manifest.json');
      const builds = pico
        ? existsSync(picoManifestPath)
          ? PicoSketchManifestSchema.parse(JSON.parse(readFileSync(picoManifestPath, 'utf8')))
              .sketches
          : []
        : (sketchManifest?.sketches ?? []);
      const demoIds = pico
        ? readdirSync(join(root, 'pico', 'sketches')).filter((n) =>
            statSync(join(root, 'pico', 'sketches', n)).isDirectory(),
          )
        : sketchIds;
      const sourceExt = pico ? 'c' : 'ino';
      if (tour.sketch && !demoIds.includes(tour.sketch))
        errors.push(`${where}: unknown sketch "${tour.sketch}"`);
      // The demo the steps run, which a load step can change.
      let running = tour.sketch;
      const groupIds = new Set([...boards.values()].flatMap((b) => b.groups.map((g) => g.id)));
      const headerPins = new Set(
        [...boards.values()].flatMap((b) =>
          Object.entries(b.headers ?? {}).flatMap(([r, labels]) =>
            labels.map((_, i) => `${r}.${i + 1}`),
          ),
        ),
      );
      for (const p of tour.related.parts)
        if (!groupIds.has(p)) errors.push(`${where}: related part "${p}" is not on the board`);
      for (const b of tour.related.blocks)
        if (!blockIds.has(b)) errors.push(`${where}: related block "${b}" is not in a chip`);
      tour.steps.forEach((step, i) => {
        const at = `${where}: steps.${i}`;
        checkAnyCitations(where, `steps.${i}.`, step.citations);
        checkBody(`${where}: step ${step.id}`, step.body, step.citations.length);
        if (step.wait?.pin && !boardPinLabels.has(step.wait.pin))
          errors.push(`${at}.wait: no header pin "${step.wait.pin}"`);
        step.actions.forEach((a, j) => {
          const act = `${at}.actions.${j}`;
          if (a.type === 'board') {
            if (a.part && !groupIds.has(a.part)) errors.push(`${act}: unknown part "${a.part}"`);
            if (a.pin && !headerPins.has(a.pin))
              errors.push(`${act}: unknown header pin "${a.pin}"`);
          }
          if (a.type === 'chip') {
            if (a.block && !blockIds.has(a.block))
              errors.push(`${act}: unknown block "${a.block}"`);
            if (a.register && !registerIds.has(a.register))
              errors.push(`${act}: unknown register "${a.register}"`);
          }
          if (a.type === 'load' && a.sketch) {
            if (!demoIds.includes(a.sketch)) errors.push(`${act}: unknown sketch "${a.sketch}"`);
            running = a.sketch;
          }
          const build = builds.find((x) => x.id === running);
          if (a.type === 'run-to-line' && build && !build.lines.some(([, line]) => line === a.line))
            errors.push(
              `${act}: line ${a.line} of ${running}.${sourceExt} is not a line the chip stops on`,
            );
          if (a.type === 'run-until' && (pico || !vectorByName.has(a.event)))
            errors.push(`${act}: unknown interrupt "${a.event}"`);
          if ((a.type === 'load' || a.type.startsWith('run')) && !running)
            errors.push(`${act}: the tour has no sketch to run`);
          for (const pin of a.type === 'tab' ? (a.watch ?? []) : [])
            if (!boardPinLabels.has(pin)) errors.push(`${act}: no header pin "${pin}"`);
        });
      });
    } catch (e) {
      errors.push(`${rel(file)}: ${(e as Error).message}`);
    }
  }

  // Ask: the retrieval test questions, and the built index (public/ask/) when there is one
  let askQuestions = 0;
  const questionsPath = join(root, 'ask', 'test-questions.json');
  if (existsSync(questionsPath)) {
    try {
      const parsed = AskTestQuestionsSchema.safeParse(
        JSON.parse(readFileSync(questionsPath, 'utf8')),
      );
      if (!parsed.success) errors.push(...formatIssues(rel(questionsPath), parsed.error));
      else {
        askQuestions = parsed.data.length;
        const ids = new Set<string>();
        for (const q of parsed.data) {
          if (ids.has(q.id)) errors.push(`${rel(questionsPath)}: duplicate id "${q.id}"`);
          ids.add(q.id);
          for (const e of q.expected) {
            const doc = docs.get(e.doc);
            if (!doc) errors.push(`${rel(questionsPath)}: ${q.id}: unknown datasheet "${e.doc}"`);
            else if (e.page > doc.pages)
              errors.push(
                `${rel(questionsPath)}: ${q.id}: page ${e.page} is past the end of "${e.doc}"`,
              );
          }
        }
      }
    } catch (e) {
      errors.push(`${rel(questionsPath)}: ${(e as Error).message}`);
    }
  }
  const manifestPath = join(root, '..', 'public', 'ask', 'manifest.json');
  if (existsSync(manifestPath)) {
    const where = 'public/ask/manifest.json';
    try {
      const parsed = AskManifestSchema.safeParse(JSON.parse(readFileSync(manifestPath, 'utf8')));
      if (!parsed.success) errors.push(...formatIssues(where, parsed.error));
      else {
        const built = new Map(parsed.data.docs.map((d) => [d.id, d.sha256]));
        const stale = registry.filter(
          (d) => !built.has(d.id) || (d.sha256 && built.get(d.id) !== d.sha256),
        );
        const gone = parsed.data.docs.filter((d) => !docs.has(d.id));
        if (stale.length || gone.length)
          errors.push(
            `${where}: the search index is out of date (${[...stale, ...gone].map((d) => d.id).join(', ')}); rebuild it with npm run ask:build`,
          );
      }
    } catch (e) {
      errors.push(`${where}: ${(e as Error).message}`);
    }
  }

  // Raspberry Pi Pico demos: content/pico/sketches/<id>/ with meta.json and <id>.c, and the
  // manifest npm run build:pico-sketches writes.
  const picoDir = join(root, 'pico', 'sketches');
  const picoIds = existsSync(picoDir)
    ? readdirSync(picoDir).filter((n) => statSync(join(picoDir, n)).isDirectory())
    : [];
  if (picoIds.length) {
    const manifestPath = join(picoDir, 'manifest.json');
    const manifest = existsSync(manifestPath)
      ? PicoSketchManifestSchema.safeParse(JSON.parse(readFileSync(manifestPath, 'utf8')))
      : null;
    if (!manifest)
      errors.push('pico/sketches/manifest.json is missing: run npm run build:pico-sketches');
    else if (!manifest.success)
      errors.push(...formatIssues('pico/sketches/manifest.json', manifest.error));
    for (const id of picoIds) {
      const where = `pico/sketches/${id}`;
      const metaFile = join(picoDir, id, 'meta.json');
      const source = join(picoDir, id, `${id}.c`);
      if (!existsSync(metaFile) || !existsSync(source)) {
        errors.push(`${where}: needs meta.json and ${id}.c`);
        continue;
      }
      const parsed = PicoSketchMetaSchema.safeParse(JSON.parse(readFileSync(metaFile, 'utf8')));
      if (!parsed.success) {
        errors.push(...formatIssues(`${where}/meta.json`, parsed.error));
        continue;
      }
      if (parsed.data.id !== id) errors.push(`${where}/meta.json: id must be "${id}"`);
      checkAnyCitations(`${where}/meta.json`, '', parsed.data.citations);
      const built = manifest?.success ? manifest.data.sketches.find((b) => b.id === id) : undefined;
      if (manifest?.success && !built)
        errors.push(`${where}: not in the manifest: run npm run build:pico-sketches`);
      else if (built) {
        const sha = createHash('sha256').update(readFileSync(source)).digest('hex');
        if (sha !== built.sourceSha256)
          errors.push(`${where}: ${id}.c changed since the build: run npm run build:pico-sketches`);
      }
      sketchCount++;
    }
  }

  // Logic lab: starter modules and the plain-English messages.
  let logicStarters = 0;
  const logicDir = join(root, 'logic');
  const orders = new Map<number, string>();
  for (const file of listFiles(join(logicDir, 'starters'), '.json')) {
    const where = rel(file);
    try {
      const parsed = LogicStarterSchema.safeParse(JSON.parse(readFileSync(file, 'utf8')));
      if (!parsed.success) {
        errors.push(...formatIssues(where, parsed.error));
        continue;
      }
      const s = parsed.data;
      logicStarters++;
      if (basename(file, '.json') !== s.id)
        errors.push(`${where}: file name must match id "${s.id}"`);
      if (!existsSync(join(logicDir, 'starters', s.file)))
        errors.push(`${where}: ${s.file} is not next to it`);
      if (orders.has(s.order))
        errors.push(`${where}: order ${s.order} is also used by ${orders.get(s.order)}`);
      orders.set(s.order, s.id);
      for (const b of s.related.blocks) {
        const block = chips.get(b.chip)?.blocks.find((x) => x.id === b.id);
        if (!block) errors.push(`${where}: related block "${b.chip}/${b.id}" is not in a chip`);
        else if (block.name !== b.name)
          errors.push(
            `${where}: related block "${b.id}" is named "${block.name}" in the chip, not "${b.name}"`,
          );
      }
      checkAnyCitations(where, '', s.citations);
      checkBody(where, s.body, s.citations.length);
    } catch (e) {
      errors.push(`${where}: ${(e as Error).message}`);
    }
  }
  // Build-the-peripheral lessons: one folder each, with lesson.json, skeleton.v and solution.v.
  let logicLessons = 0;
  const lessonDir = join(logicDir, 'lessons');
  const lessonOrders = new Map<number, string>();
  for (const file of listFiles(lessonDir, '.json')) {
    const where = rel(file);
    if (basename(file) !== 'lesson.json') {
      errors.push(`${where}: a lesson folder holds lesson.json, skeleton.v and solution.v`);
      continue;
    }
    try {
      const parsed = LogicLessonSchema.safeParse(JSON.parse(readFileSync(file, 'utf8')));
      if (!parsed.success) {
        errors.push(...formatIssues(where, parsed.error));
        continue;
      }
      const l = parsed.data;
      logicLessons++;
      const folder = basename(join(file, '..'));
      if (folder !== l.id) errors.push(`${where}: folder name must match id "${l.id}"`);
      for (const v of ['skeleton.v', 'solution.v'])
        if (!existsSync(join(file, '..', v))) errors.push(`${where}: ${v} is missing`);
      if (!sketchIds.includes(l.sketch)) errors.push(`${where}: unknown sketch "${l.sketch}"`);
      const block = chips.get(l.block.chip)?.blocks.find((x) => x.id === l.block.id);
      if (!block) errors.push(`${where}: block "${l.block.chip}/${l.block.id}" is not in a chip`);
      else if (block.name !== l.block.name)
        errors.push(
          `${where}: block "${l.block.id}" is named "${block.name}" in the chip, not "${l.block.name}"`,
        );
      if (lessonOrders.has(l.order))
        errors.push(`${where}: order ${l.order} is also used by ${lessonOrders.get(l.order)}`);
      lessonOrders.set(l.order, l.id);
      const stepIds = new Set<string>();
      l.steps.forEach((step, i) => {
        if (stepIds.has(step.id)) errors.push(`${where}: duplicate step id "${step.id}"`);
        stepIds.add(step.id);
        checkAnyCitations(where, `steps.${i}.`, step.citations);
        checkBody(`${where}: step ${step.id}`, step.body, step.citations.length);
      });
    } catch (e) {
      errors.push(`${where}: ${(e as Error).message}`);
    }
  }

  // Circuit lessons: cited steps, real example circuits, and checks naming their components.
  let circuitLessons = 0;
  for (const file of listFiles(join(root, 'circuit/lessons'), '.json')) {
    const where = rel(file);
    const parsed = CircuitLessonSchema.safeParse(JSON.parse(readFileSync(file, 'utf8')));
    if (!parsed.success) {
      errors.push(...formatIssues(where, parsed.error));
      continue;
    }
    circuitLessons++;
    if (!file.endsWith(`/${parsed.data.id}.json`))
      errors.push(`${where}: the file name must be the lesson id, ${parsed.data.id}.json`);
    let ids = new Set<string>();
    parsed.data.steps.forEach((step, i) => {
      const at = `${where}: step ${step.id}`;
      checkAnyCitations(where, `steps.${i}.`, step.citations);
      if (step.profiles.length) {
        // Profile sources are listed under the step; markers, when present, must still resolve.
        const used = new Set(citesIn(step.body));
        for (const n of used)
          if (n < 1 || n > step.citations.length)
            errors.push(`${at}: cites [${n}], but there are ${step.citations.length} citations`);
        for (let n = 1; n <= step.citations.length; n++)
          if (!used.has(n)) errors.push(`${at}: citation [${n}] is never used in the text`);
      } else checkBody(at, step.body, step.citations.length);
      if (step.load) {
        if (!(EXAMPLES as readonly string[]).includes(step.load))
          errors.push(`${at}: "${step.load}" is not an example circuit`);
        else ids = new Set(electricalExample(step.load as Example).components.map((c) => c.id));
      }
      const named = [
        step.select,
        ...step.checks.map(({ check: c }) =>
          'component' in c
            ? c.component
            : c.kind === 'current'
              ? c.branch.split(':')[0]
              : c.kind === 'voltage'
                ? c.terminal.split('/')[0]
                : undefined,
        ),
      ].filter((id): id is string => !!id && !id.startsWith('gpio') && !id.startsWith('uart'));
      for (const id of named)
        if (!ids.has(id)) errors.push(`${at}: "${id}" is not a component of the loaded circuit`);
    });
  }

  const messagesPath = join(logicDir, 'messages.json');
  const electricalPath = join(root, 'circuit/electrical.json');
  if (existsSync(electricalPath)) {
    const parsed = ElectricalProfilesSchema.safeParse(
      JSON.parse(readFileSync(electricalPath, 'utf8')),
    );
    if (!parsed.success) errors.push(...formatIssues(rel(electricalPath), parsed.error));
  }
  if (existsSync(messagesPath)) {
    const where = rel(messagesPath);
    const parsed = LogicMessagesSchema.safeParse(JSON.parse(readFileSync(messagesPath, 'utf8')));
    if (!parsed.success) errors.push(...formatIssues(where, parsed.error));
    else {
      const ids = new Set(parsed.data.map((m) => m.id));
      for (const id of MESSAGE_IDS)
        if (!ids.has(id)) errors.push(`${where}: no text for message "${id}"`);
      parsed.data.forEach((m, i) => {
        if (!(MESSAGE_IDS as readonly string[]).includes(m.id))
          errors.push(`${where}: "${m.id}" is not a message the lab can show`);
        checkAnyCitations(where, `${i}.`, m.citations);
        checkBody(`${where}: ${m.id}`, m.body, m.citations.length);
      });
    }
  } else if (logicStarters) errors.push('logic/messages.json is missing');

  return {
    errors,
    counts: {
      logicStarters,
      logicLessons,
      datasheets: registry.length,
      boards: boards.size,
      parts: parts.size,
      pins: pinCards,
      chips: chips.size,
      lessons,
      circuitLessons,
      askQuestions,
      sketches: sketchCount,
    },
  };
}
