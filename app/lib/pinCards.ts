import { parseFrontmatter } from './frontmatter';
import type { PinCard, PinCardMeta } from '../schemas';

// Bundled at build time and validated by `npm run check:content`, like part cards.
const files = import.meta.glob('../../content/pins/**/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

/** "board/REFDES.PAD" → the card that explains that pin. */
const byPin = new Map<string, PinCard>();
for (const raw of Object.values(files)) {
  const { data, body } = parseFrontmatter(raw);
  const card = { ...(data as PinCardMeta), body };
  for (const pin of card.pins) byPin.set(`${card.board}/${pin}`, card);
}

export function getPinCard(board: string, pinId: string): PinCard | undefined {
  return byPin.get(`${board}/${pinId}`);
}
