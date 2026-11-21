import { Fragment, type ReactNode } from 'react';
import { keepUnits, paragraphsOf, piecesOf } from '../../lib/citations';
import { externalUrl, getDatasheet, isHosted } from '../../lib/datasheets';
import type { Citation } from '../../schemas';

type Props = {
  body: string;
  citations: Citation[];
  onOpenCitation: (citation: Citation) => void;
};

/**
 * A card's text with its citation markers turned into links, followed by the list of sources.
 * Hosted documents open in the app's viewer; link-only ones open the official PDF in a new tab.
 */
export function CardBody({ body, citations, onOpenCitation }: Props) {
  const cite = (n: number, label: ReactNode, className: string) => {
    const c = citations[n - 1];
    const doc = c && getDatasheet(c.doc);
    if (!c || !doc) return null;
    // Markers show only a number, so they carry the full name; list entries show it as text.
    const title = `${doc.title}, page ${c.page}`;
    const marker = className === 'cite-marker';
    return isHosted(doc) ? (
      <button
        type="button"
        className={className}
        onClick={() => onOpenCitation(c)}
        aria-label={marker ? `Source ${n}: ${title}` : undefined}
      >
        {label}
      </button>
    ) : (
      <a
        className={className}
        href={externalUrl(doc, c)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={marker ? `Source ${n}: ${title} (opens the PDF in a new tab)` : undefined}
      >
        {label}
      </a>
    );
  };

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
                    <Fragment key={n}>{cite(n, n, 'cite-marker')}</Fragment>
                  ))}
                </span>
              ),
            )}
          </p>
        ))}
      </div>

      <section className="sources" aria-labelledby="sources-title">
        <h3 id="sources-title">Sources</h3>
        <ol>
          {citations.map((c, i) => {
            const doc = getDatasheet(c.doc);
            if (!doc) return null;
            return (
              <li key={i}>
                <span className="source-number">{i + 1}</span>
                <span className="source-text">
                  {cite(
                    i + 1,
                    <>
                      {doc.title}, page {c.page}
                    </>,
                    'source-link',
                  )}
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
    </>
  );
}
