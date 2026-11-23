import profiles from '../../../content/circuit/electrical.json';
import type { Finding } from '../../lib/circuit/electrical/types';

/** The page-cited sources behind one electrical model profile (content/circuit/electrical.json). */
export function ProfileReferences({ source }: { source: Finding['source'] }) {
  return profiles
    .find((p) => p.id === source)!
    .references.map((r) => (
      <a key={r.url + r.page} href={`${r.url}#page=${r.page}`} target="_blank" rel="noreferrer">
        {r.title}, p. {r.page}
      </a>
    ));
}
