import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import type { z } from 'zod';
import { parseFrontmatter } from '../../app/lib/frontmatter';
import {
  ChipModelSchema,
  DatasheetRegistrySchema,
  PartCardMetaSchema,
  TourSchema,
  type ChipModel,
  type Citation,
  type DatasheetRegistry,
  type PartCardMeta,
  type Tour,
} from '../../app/schemas';

export type ContentReport = {
  errors: string[];
  counts: { datasheets: number; parts: number; chips: number; lessons: number };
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
export function validateContent(root: string): ContentReport {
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
    });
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
      if (part.chip && !chips.has(part.chip))
        errors.push(`${rel(file)}: unknown chip "${part.chip}"`);
      if (parts.has(part.id)) errors.push(`${rel(file)}: duplicate part id "${part.id}"`);
      checkCitations(rel(file), '', part.citations);
      parts.set(part.id, part);
    } catch (e) {
      errors.push(`${rel(file)}: ${(e as Error).message}`);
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

  return {
    errors,
    counts: { datasheets: registry.length, parts: parts.size, chips: chips.size, lessons },
  };
}
