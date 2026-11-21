import registryJson from '../../content/datasheets/registry.json';
import type { Citation, DatasheetDoc } from '../schemas';

/** Validated by `npm run check:content`, so trusted here. */
export const datasheets = registryJson as unknown as DatasheetDoc[];
const byId = new Map(datasheets.map((d) => [d.id, d]));

export const getDatasheet = (id: string) => byId.get(id);

/** Hosted PDFs open in the app's viewer; link-only ones open on the maker's site. */
export const isHosted = (doc: DatasheetDoc) => doc.license === 'redistributable' && !!doc.file;

/** URL of a hosted PDF, served from public/. */
export const hostedUrl = (doc: DatasheetDoc) => `${import.meta.env.BASE_URL}${doc.file}`;

/** External link that opens the official PDF at the cited page (browsers honour #page=N). */
export const externalUrl = (doc: DatasheetDoc, citation: Pick<Citation, 'page'>) =>
  `${doc.url}#page=${citation.page}`;
