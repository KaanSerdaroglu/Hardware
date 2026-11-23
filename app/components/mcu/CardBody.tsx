import { Fragment, useContext, useId, type ReactNode } from 'react';
import { keepUnits, paragraphsOf, piecesOf } from '../../lib/citations';
import { codeUrl, externalUrl, getCodeSource, getDatasheet, isHosted } from '../../lib/datasheets';
import { isCodeCitation, type AnyCitation, type Citation } from '../../schemas';
import { FoldSources } from './foldSources';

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
  citation: AnyCitation | undefined;
  n: number;
  marker: boolean;
  onOpenCitation: OpenCitation;
  children: ReactNode;
}) {
  if (citation && isCodeCitation(citation)) {
    const source = getCodeSource(citation.source);
    if (!source) return null;
    const title = `${source.title} ${source.version}, ${citation.file}, lines ${citation.lines[0]}–${citation.lines[1]}`;
    return (
      <a
        className={marker ? 'cite-marker' : 'source-link'}
        href={codeUrl(source, citation)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={marker ? `Source ${n}: ${title} (opens the code in a new tab)` : undefined}
      >
        {children}
      </a>
    );
  }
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
  citations: AnyCitation[];
  onOpenCitation: OpenCitation;
  title?: string;
}) {
  const id = useId();
  const fold = useContext(FoldSources);
  const list = (
    <ol>
      {citations.map((c, i) => {
        if (isCodeCitation(c)) {
          const source = getCodeSource(c.source);
          if (!source) return null;
          return (
            <li key={i}>
              <span className="source-number">{i + 1}</span>
              <span className="source-text">
                <CiteLink citation={c} n={i + 1} marker={false} onOpenCitation={onOpenCitation}>
                  {source.title} {source.version}, <span className="mono">{c.file}</span>, lines{' '}
                  {c.lines[0]}–{c.lines[1]}
                </CiteLink>
                {c.quote && <q className="source-quote mono">{c.quote}</q>}
                <span className="source-note">Opens the code on GitHub in a new tab</span>
              </span>
            </li>
          );
        }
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
  );
  if (fold)
    return (
      <section className="sources folded" aria-labelledby={id}>
        <details>
          <summary>
            <span id={id}>{title}</span> <span className="sources-count">{citations.length}</span>
          </summary>
          {list}
        </details>
      </section>
    );
  return (
    <section className="sources" aria-labelledby={id}>
      <h3 id={id}>{title}</h3>
      {list}
    </section>
  );
}

type Props = {
  body: string;
  citations: AnyCitation[];
  onOpenCitation: OpenCitation;
};

/** Text with `code` spans set in the mono face (Verilog in the logic lab); units kept together. */
export function CodeText({ text }: { text: string }) {
  return text.split(/(`[^`]+`)/).map((part, k) =>
    part.startsWith('`') && part.endsWith('`') && part.length > 2 ? (
      <code key={k} className="mono">
        {part.slice(1, -1)}
      </code>
    ) : (
      <Fragment key={k}>{keepUnits(part)}</Fragment>
    ),
  );
}

/** A card's text with its citation markers turned into links, followed by the list of sources. */
export function CardBody({ body, citations, onOpenCitation }: Props) {
  return (
    <>
      <div className="part-body">
        {paragraphsOf(body).map((para, i) => (
          <p key={i}>
            {piecesOf(para).map((piece, j) =>
              'text' in piece ? (
                <CodeText key={j} text={piece.text} />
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
