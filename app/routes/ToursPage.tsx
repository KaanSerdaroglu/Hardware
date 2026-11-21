import { useState } from 'react';
import { Link } from 'react-router';
import { Segmented } from '../components/Segmented';
import { sketchById } from '../lib/sketches';
import { loadSuggestions, saveSuggestions, tours } from '../lib/tours';

/** The guided tours, and the switch that turns tour suggestions off for a clean free view. */
export function ToursPage() {
  const [suggest, setSuggest] = useState(loadSuggestions);
  return (
    <div className="page tours-page">
      <h1>Guided tours</h1>
      <p className="tours-intro">
        Each tour follows one sketch line by line, from the board to the chip and back, and shows
        what every line makes the ATmega328P do.
      </p>
      <ol className="tour-list">
        {tours.map((t) => (
          <li key={t.id}>
            <h2>
              <Link to={`/mcu?tour=${t.id}&step=1`}>{t.title}</Link>
            </h2>
            <p>{t.summary}</p>
            <p className="muted">
              {t.steps.length} steps
              {t.sketch && sketchById.get(t.sketch)
                ? `, sketch: ${sketchById.get(t.sketch)!.title}`
                : ''}
              {t.status === 'draft' ? ', draft' : ''}
            </p>
          </li>
        ))}
      </ol>
      <section className="tour-suggest" aria-labelledby="tour-suggest-title">
        <h2 id="tour-suggest-title">Tour suggestions</h2>
        <p className="muted">
          When on, the lab welcomes you with a tour and its cards offer “Take the tour”. Turn them
          off to explore freely; this page always lists the tours.
        </p>
        <Segmented
          label="Tour suggestions"
          options={[
            { value: 'on', label: 'On' },
            { value: 'off', label: 'Off' },
          ]}
          value={suggest ? 'on' : 'off'}
          onChange={(v) => {
            setSuggest(v === 'on');
            saveSuggestions(v === 'on');
          }}
        />
      </section>
    </div>
  );
}
