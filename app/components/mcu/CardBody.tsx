import { Fragment, useId, type ReactNode } from 'react';
import { keepUnits, paragraphsOf, piecesOf } from '../../lib/citations';
import { externalUrl, getDatasheet, isHosted } from '../../lib/datasheets';
import type { Citation } from '../../schemas';

type OpenCitation = (citation: Citation) => void;

/**
 * A link to one source. Hosted documents open in the app's viewer; link-only ones open the
 * official PDF in a new tab. Markers show only a number, so they carry the full name.
 */
export function CiteLink({
  citation,
  n,
  marker,
  onOpenCitation,
  children,
}: {
  citation: Citation | undefined;
  n: number;
  marker: boolean;
  onOpenCitation: OpenCitation;
  children: ReactNode;
}) {
  const doc = citation && getDatasheet(citation.doc);
  if (!citation || !doc) return null;
  const title = `${doc.title}, page ${citation.page}`;
  const className = marker ? 'cite-marker' : 'source-link';
  return isHosted(doc) ? (
    <button
      type="button"
      className={className}
      onClick={() => onOpenCitation(citation)}
      aria-label={marker ? `Source ${n}: ${title}` : undefined}
    >
      {children}
    </button>
  ) : (
    <a
      className={className}
      href={externalUrl(doc, citation)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={marker ? `Source ${n}: ${title} (opens the PDF in a new tab)` : undefined}
    >
      {children}
    </a>
  );
}

/** The numbered list of sources under a card. */
export function Sources({
  citations,
  onOpenCitation,
  title = 'Sources',
}: {
  citations: Citation[];
  onOpenCitation: OpenCitation;
  title?: string;
}) {
  const id = useId();
  return (
    <section className="sources" aria-labelledby={id}>
      <h3 id={id}>{title}</h3>
      <ol>
        {citations.map((c, i) => {
          const doc = getDatasheet(c.doc);
          if (!doc) return null;
          return (
            <li key={i}>
              <span className="source-number">{i + 1}</span>
              <span className="source-text">
                <CiteLink citation={c} n={i + 1} marker={false} onOpenCitation={onOpenCitation}>
                  {doc.title}, page {c.page}
                </CiteLink>
                {c.section && <span className="source-section">{c.section}</span>}
                {c.quote && <q className="source-quote">{c.quote}</q>}
                {!isHosted(doc) && (
                  <span className="source-note">Opens the full PDF in a new tab</span>
                )}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

type Props = {
  body: string;
  citations: Citation[];
  onOpenCitation: OpenCitation;
};

/** A card's text with its citation markers turned into links, followed by the list of sources. */
export function CardBody({ body, citations, onOpenCitation }: Props) {
  return (
    <>
      <div className="part-body">
        {paragraphsOf(body).map((para, i) => (
          <p key={i}>
            {piecesOf(para).map((piece, j) =>
              'text' in piece ? (
                <Fragment key={j}>{keepUnits(piece.text)}</Fragment>
              ) : (
                <span key={j} className="cite-group">
                  {piece.cites.map((n) => (
                    <CiteLink
                      key={n}
                      citation={citations[n - 1]}
                      n={n}
                      marker
                      onOpenCitation={onOpenCitation}
                    >
                      {n}
                    </CiteLink>
                  ))}
                </span>
              ),
            )}
          </p>
        ))}
      </div>
      <Sources citations={citations} onOpenCitation={onOpenCitation} />
    </>
  );
}
