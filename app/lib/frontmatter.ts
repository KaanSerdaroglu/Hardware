import { parse } from 'yaml';

export type Frontmatter = { data: unknown; body: string };

const FENCE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;

/** Splits a Markdown file into its YAML front matter and body. */
export function parseFrontmatter(raw: string): Frontmatter {
  const match = FENCE.exec(raw);
  if (!match) throw new Error('missing YAML front matter (a block between --- lines at the top)');
  return { data: parse(match[1] ?? '') ?? {}, body: (match[2] ?? '').trim() };
}
