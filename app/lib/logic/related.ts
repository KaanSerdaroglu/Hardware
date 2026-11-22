import type { LogicStarter } from '../../schemas';

// Only the starters' metadata, so the chip explorer can link to them without loading the lab.
const metas = import.meta.glob('../../../content/logic/starters/*.json', {
  import: 'default',
  eager: true,
}) as Record<string, LogicStarter>;

/** Logic-lab starters that work like this chip block, for its card's link to the lab. */
export const startersForBlock = (blockId: string) =>
  Object.values(metas)
    .filter((s) => s.related.blocks.some((b) => b.id === blockId))
    .sort((a, b) => a.order - b.order);
