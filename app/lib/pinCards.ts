import type { Frontmatter } from './frontmatter';
import type { PinCard, PinCardMeta } from '../schemas';

// Bundled at build time and validated by `npm run check:content`, like part cards.
const files = import.meta.glob('../../content/pins/**/*.md', {
  // Split into front matter and body at build time (the "cards" plugin in vite.config.ts).
  query: '?card',
  import: 'default',
  eager: true,
}) as Record<string, Frontmatter>;

/** "board/REFDES.PAD" → the card that explains that pin. */
const byPin = new Map<string, PinCard>();
for (const { data, body } of Object.values(files)) {
  const card = { ...(data as PinCardMeta), body };
  for (const pin of card.pins) byPin.set(`${card.board}/${pin}`, card);
}

export function getPinCard(board: string, pinId: string): PinCard | undefined {
  return byPin.get(`${board}/${pinId}`);
}
