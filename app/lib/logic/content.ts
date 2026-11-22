import type { LogicMessage, LogicStarter } from '../../schemas';
import type { MessageId } from './diagnose';

// Bundled at build time and validated by `npm run check:content`, like the other content.
const metas = import.meta.glob('../../../content/logic/starters/*.json', {
  import: 'default',
  eager: true,
}) as Record<string, LogicStarter>;
const sources = import.meta.glob('../../../content/logic/starters/*.v', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;
const messageList = Object.values(
  import.meta.glob('../../../content/logic/messages.json', { import: 'default', eager: true }),
)[0] as LogicMessage[] | undefined;

export type Starter = LogicStarter & { source: string };

export const starters: Starter[] = Object.values(metas)
  .map((m) => ({
    ...m,
    source: Object.entries(sources).find(([p]) => p.endsWith(`/${m.file}`))?.[1] ?? '',
  }))
  .sort((a, b) => a.order - b.order);

export const starterById = new Map(starters.map((s) => [s.id, s]));

export const messageById = new Map((messageList ?? []).map((m) => [m.id as MessageId, m]));

/** The learner's own module: starts as the smallest module that builds. */
export const MINE_ID = 'mine';
export const MINE_TEMPLATE = `// Your own module. Change it and press Build to see its circuit.
module mine (
    input  a,
    output y
);
  assign y = a;
endmodule
`;

const KEY = (id: string) => `hardware-explorer:logic:${id}`;

/** The learner's edited version of a module, if they changed it. */
export function loadEdit(id: string): string | null {
  try {
    return localStorage.getItem(KEY(id));
  } catch {
    return null;
  }
}

/** Saves an edit; saving the original text (or null) forgets it. */
export function saveEdit(id: string, source: string | null) {
  try {
    if (source === null || source === originalOf(id)) localStorage.removeItem(KEY(id));
    else localStorage.setItem(KEY(id), source);
  } catch {
    // Private windows may refuse storage; edits then last until the tab closes.
  }
}

export const originalOf = (id: string) =>
  id === MINE_ID ? MINE_TEMPLATE : (starterById.get(id)?.source ?? '');
