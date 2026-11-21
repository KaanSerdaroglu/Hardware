import { parseFrontmatter } from './frontmatter';
import type { PartCard, PartCardMeta } from '../schemas';

// Part cards are bundled at build time. `npm run check:content` validates them in CI,
// so the browser skips schema parsing and keeps zod out of the bundle.
const files = import.meta.glob('../../content/parts/**/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const cards = new Map<string, PartCard>();
for (const raw of Object.values(files)) {
  const { data, body } = parseFrontmatter(raw);
  const meta = data as PartCardMeta;
  cards.set(`${meta.board}/${meta.id}`, { ...meta, body });
}

export function getPartCard(board: string, id: string): PartCard | undefined {
  return cards.get(`${board}/${id}`);
}
