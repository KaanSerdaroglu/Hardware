import { labOfBoard, tourHref, useLab } from '../../lib/lab';
import { Link } from 'react-router';
import { saveSuggestions, saveWelcomed, tours } from '../../lib/tours';

/** Shown once, on a first visit to the lab: what it is, and where to start. */
export function WelcomeCard({ onExplore }: { onExplore: () => void }) {
  const lab = useLab();
  const first = tours.find((t) => labOfBoard(t.board).id === lab.id);
  return (
    <div className="part-card welcome-card">
      <h2>Welcome to the lab</h2>
      <p>
        This is {lab.id === 'pico' ? 'a Raspberry Pi Pico' : 'an Arduino Uno'} you can take apart.
        Click any part of the board to see what it is, look inside its chip, and run real code on it
        to watch the chip work.
      </p>
      {first && (
        <p>
          <Link className="button-primary" to={tourHref(first)} onClick={() => saveWelcomed()}>
            Start with the {first.title} tour
          </Link>
        </p>
      )}
      <p>
        <button
          type="button"
          className="inline-link"
          onClick={() => {
            saveWelcomed();
            saveSuggestions(false);
            onExplore();
          }}
        >
          Explore on my own
        </button>
      </p>
      <p className="hint">All tours, and the switch for these suggestions, are under Tours.</p>
    </div>
  );
}
