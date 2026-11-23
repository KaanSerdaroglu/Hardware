import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { labOfBoard, tourHref, useLab } from '../../lib/lab';
import { saveWelcomed, tours } from '../../lib/tours';

/** The right panel's tour list: the tours for the board on screen, and where to find the rest. */
export function TourShelf({ focusOnOpen = false }: { focusOnOpen?: boolean }) {
  const lab = useLab();
  const heading = useRef<HTMLHeadingElement>(null);
  const here = tours.filter((t) => labOfBoard(t.board).id === lab.id);

  // Opened on purpose (the Tours button, T, or the end of a tour), focus follows it; opened by
  // itself on a first visit, it leaves focus alone.
  useEffect(() => {
    if (focusOnOpen) heading.current?.focus();
  }, [focusOnOpen]);

  return (
    <section className="part-card tour-shelf" aria-labelledby="tour-shelf-title">
      <h2 id="tour-shelf-title" ref={heading} tabIndex={-1}>
        Tours of the {lab.id === 'pico' ? 'Pico' : 'Uno'}
      </h2>
      <p className="tour-shelf-intro">
        Each tour runs a real sketch one line at a time and shows what the chip does. Or click any
        part of the board to read about it.
      </p>
      <ol className="tour-shelf-list">
        {here.map((t) => (
          <li key={t.id}>
            <Link to={tourHref(t)} onClick={() => saveWelcomed()}>
              {t.title}
            </Link>
            <p>{t.summary}</p>
            <p className="muted">
              {t.steps.length} steps{t.status === 'draft' ? ', draft' : ''}
            </p>
          </li>
        ))}
      </ol>
      <p className="hint">
        <Link to="/tours">All tours and lessons</Link>, and the switch for tour suggestions.
      </p>
    </section>
  );
}
