import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import type { z } from 'zod';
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
  TourSchema,
  type BoardParts,
  type ChipModel,
  type Citation,
  type DatasheetRegistry,
  type PartCardMeta,
  type Tour,
} from '../../app/schemas';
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
    askQuestions: number;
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
      chip.blocks.forEach((b, i) => checkCitations(rel(file), `blocks.${i}.`, b.citations));
      chip.registers.forEach((r, i) => checkCitations(rel(file), `registers.${i}.`, r.citations));
      chips.set(chip.id, chip);
    } catch (e) {
      errors.push(`${rel(file)}: ${(e as Error).message}`);
    }
  }

  // Boards: generated geometry + hand-written part groups
  const boards = new Map<string, BoardParts>();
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
      tour.steps.forEach((step, i) =>
        step.actions.forEach((a, j) => {
          const at = `${rel(file)}: steps.${i}.actions.${j}`;
          if (a.type === 'select-part' && !parts.has(a.part))
            errors.push(`${at}: unknown part "${a.part}"`);
          if (a.type === 'open-chip' && !chips.has(a.chip))
            errors.push(`${at}: unknown chip "${a.chip}"`);
          if (a.type === 'open-block' && !blockIds.has(a.block))
            errors.push(`${at}: unknown block "${a.block}"`);
          if (a.type === 'watch-register' && !registerIds.has(a.register))
            errors.push(`${at}: unknown register "${a.register}"`);
        }),
      );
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

  return {
    errors,
    counts: {
      datasheets: registry.length,
      boards: boards.size,
      parts: parts.size,
      pins: pinCards,
      chips: chips.size,
      lessons,
      askQuestions,
    },
  };
}
