import type { Tour } from '../schemas';

// Bundled at build time and validated by `npm run check:content`.
const files = import.meta.glob('../../content/lessons/*.json', {
  import: 'default',
  eager: true,
}) as Record<string, Tour>;

export const tours: Tour[] = Object.values(files)
  .filter((t) => t.lab === 'mcu')
  .sort((a, b) => a.order - b.order);
export const tourById = new Map(tours.map((t) => [t.id, t]));

/** Tours that offer themselves on a part's or block's card. */
export const toursForPart = (groupId: string) =>
  tours.filter((t) => t.related?.parts?.includes(groupId));
export const toursForBlock = (blockId: string) =>
  tours.filter((t) => t.related?.blocks?.includes(blockId));

const SUGGEST_KEY = 'hardware-explorer:tour-suggestions';
const WELCOMED_KEY = 'hardware-explorer:welcomed';
const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage can be refused (private windows); the choice then lasts for this visit only.
  }
};

/** Whether the lab suggests tours: the welcome card and "Take the tour" links. On by default. */
export const loadSuggestions = () => read(SUGGEST_KEY) !== 'off';
export const saveSuggestions = (on: boolean) => write(SUGGEST_KEY, on ? 'on' : 'off');
/** True once the learner has seen the welcome card and made a choice. */
export const loadWelcomed = () => read(WELCOMED_KEY) === 'yes';
export const saveWelcomed = () => write(WELCOMED_KEY, 'yes');
