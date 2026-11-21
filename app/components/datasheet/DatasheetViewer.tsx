import { useCallback, useEffect, useRef, useState } from 'react';
import { getDocument, GlobalWorkerOptions, TextLayer, type PDFDocumentProxy } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { getDatasheet, hostedUrl } from '../../lib/datasheets';
import { findQuoteSpans } from '../../lib/quoteMatch';
import type { Citation } from '../../schemas';

GlobalWorkerOptions.workerSrc = workerUrl;

/** Loaded documents, kept while the page is open so reopening a source is instant. */
const loaded = new Map<string, Promise<PDFDocumentProxy>>();
const load = (url: string) => {
  if (!loaded.has(url)) loaded.set(url, getDocument({ url }).promise);
  return loaded.get(url)!;
};

const ZOOMS = [1, 1.5, 2, 3, 4];

type Props = {
  citation: Citation;
  onClose: () => void;
};

/**
 * Shows a hosted datasheet at the cited page, with the quoted passage marked.
 * Loaded on demand (React.lazy), so PDF.js stays out of the main bundle.
 */
export default function DatasheetViewer({ citation, onClose }: Props) {
  const doc = getDatasheet(citation.doc)!;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(citation.page);
  const [zoom, setZoom] = useState(0);
  const [pages, setPages] = useState(doc.pages);
  // The last finished render, as "page:zoom"; anything else on screen is still loading.
  const [done, setDone] = useState<{ key: string; ok: boolean; found: boolean | null } | null>(
    null,
  );
  const key = `${page}:${zoom}`;
  const status = done?.key !== key ? 'loading' : done.ok ? 'ready' : 'error';
  const found = done?.key === key ? done.found : null;

  // Open as a modal dialog; on close, give focus back to the citation that opened it.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => opener?.focus();
  }, []);

  /** Draws the page and its text layer; resolves to what the toolbar needs to know. */
  const render = useCallback(
    async (signal: { cancelled: boolean }) => {
      const key = `${page}:${zoom}`;
      const container = pageRef.current;
      const scroller = scrollRef.current;
      if (!container || !scroller) return null;
      try {
        const pdf = await load(hostedUrl(doc));
        if (signal.cancelled) return null;
        const pdfPage = await pdf.getPage(page);
        const base = pdfPage.getViewport({ scale: 1 });
        const fitWidth = Math.max(scroller.clientWidth - 32, 200) / base.width;
        const scale = fitWidth * ZOOMS[zoom]!;
        const viewport = pdfPage.getViewport({ scale });
        const ratio = window.devicePixelRatio || 1;

        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(viewport.width * ratio);
        canvas.height = Math.floor(viewport.height * ratio);
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;
        await pdfPage.render({
          canvas,
          viewport,
          transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0],
        }).promise;
        if (signal.cancelled) return null;

        const textDiv = document.createElement('div');
        textDiv.className = 'textLayer';
        const textLayer = new TextLayer({
          textContentSource: pdfPage.streamTextContent(),
          container: textDiv,
          viewport,
        });
        await textLayer.render();
        if (signal.cancelled) return null;

        container.replaceChildren(canvas, textDiv);
        container.style.width = `${viewport.width}px`;
        container.style.height = `${viewport.height}px`;
        container.style.setProperty('--total-scale-factor', String(scale));

        let marks: HTMLElement[] = [];
        const marking = !!citation.quote && page === citation.page;
        if (marking) {
          const hits = findQuoteSpans(textLayer.textContentItemsStr, citation.quote!);
          marks = hits.map((i) => textLayer.textDivs[i]!).filter(Boolean);
          for (const el of marks) el.classList.add('quote-mark');
        }
        if (marks[0]) marks[0].scrollIntoView({ block: 'center', inline: 'center' });
        else scroller.scrollTo({ top: 0, left: 0 });
        return { pages: pdf.numPages, key, ok: true, found: marking ? marks.length > 0 : null };
      } catch {
        return { pages: null, key, ok: false, found: null };
      }
    },
    [doc, page, zoom, citation],
  );

  useEffect(() => {
    const signal = { cancelled: false };
    void render(signal).then((result) => {
      if (signal.cancelled || !result) return;
      if (result.pages) setPages(result.pages);
      setDone({ key: result.key, ok: result.ok, found: result.found });
    });
    return () => {
      signal.cancelled = true;
    };
  }, [render]);

  return (
    <dialog
      ref={dialogRef}
      className="pdf-viewer"
      aria-labelledby="pdf-viewer-title"
      onClose={onClose}
      onCancel={onClose}
    >
      <header className="pdf-viewer-bar">
        <div className="pdf-viewer-heading">
          <h2 id="pdf-viewer-title">{doc.title}</h2>
          <p className="muted">
            Page {page} of {pages}
            {citation.section && page === citation.page && <> — {citation.section}</>}
          </p>
        </div>
        <div className="pdf-viewer-controls" role="group" aria-label="Page and zoom">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            aria-label="Previous page"
          >
            ‹
          </button>
          <button
            type="button"
            onClick={() => setPage((p) => Math.min(pages, p + 1))}
            disabled={page >= pages}
            aria-label="Next page"
          >
            ›
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0, z - 1))}
            disabled={zoom === 0}
            aria-label="Zoom out"
          >
            −
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(ZOOMS.length - 1, z + 1))}
            disabled={zoom === ZOOMS.length - 1}
            aria-label="Zoom in"
          >
            +
          </button>
          <a href={`${hostedUrl(doc)}#page=${page}`} target="_blank" rel="noopener noreferrer">
            Open PDF
          </a>
          <button type="button" className="pdf-viewer-close" onClick={onClose}>
            Close
          </button>
        </div>
      </header>

      {citation.quote && page === citation.page && (
        <p className="pdf-viewer-quote">
          <q>{citation.quote}</q>
          {found === false && status === 'ready' && (
            <span className="muted">
              {' '}
              (not marked: the passage is drawn as graphics on this page)
            </span>
          )}
        </p>
      )}

      <div className="pdf-viewer-scroll" ref={scrollRef}>
        {status === 'loading' && <p className="pdf-viewer-status">Loading page {page}…</p>}
        {status === 'error' && (
          <p className="pdf-viewer-status">
            This page could not be shown. <a href={hostedUrl(doc)}>Open the PDF</a> instead.
          </p>
        )}
        <div className="pdf-page" ref={pageRef} hidden={status === 'error'} />
      </div>

      <footer className="pdf-viewer-foot muted">
        {doc.manufacturer}. {doc.licenseNote}
      </footer>
    </dialog>
  );
}
