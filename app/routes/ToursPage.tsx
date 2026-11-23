import { tourHref } from '../lib/lab';
import { useState } from 'react';
import { Link } from 'react-router';
import { Segmented } from '../components/Segmented';
import { sketchById } from '../lib/sketches';
import { loadSuggestions, saveSuggestions, tours } from '../lib/tours';
import { lessonList } from '../lib/logic/related';
import { circuitLessonHref, circuitLessons, loadFinished } from '../lib/circuit/lessons';

/** The guided tours, and the switch that turns tour suggestions off for a clean free view. */
export function ToursPage() {
  const [suggest, setSuggest] = useState(loadSuggestions);
  const [finished] = useState(loadFinished);
  return (
    <div className="page tours-page">
      <h1>Tours and lessons</h1>
      <p className="tours-intro">
        Each tour follows one sketch line by line, from the board to the chip and back, and shows
        what every line makes the ATmega328P do.
      </p>
      <ol className="tour-list">
        {tours.map((t) => (
          <li key={t.id}>
            <h2>
              <Link to={tourHref(t)}>{t.title}</Link>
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
      <section aria-labelledby="lessons-title">
        <h2 id="lessons-title" className="tours-section-title">
          Lessons: build the block yourself
        </h2>
        <p className="tours-intro">
          In the logic lab, write the Verilog for a block of the ATmega328P and compare it, tick by
          tick, with the real block running a demo.
        </p>
        <ol className="tour-list">
          {lessonList().map((l) => (
            <li key={l.id}>
              <h3>
                <Link to={`/logic?lesson=${l.id}`}>{l.title}</Link>
              </h3>
              <p>{l.summary}</p>
              <p className="muted">
                {l.steps.length} steps, {l.block.name}
                {l.status === 'draft' ? ', draft' : ''}
              </p>
            </li>
          ))}
        </ol>
      </section>
      <section aria-labelledby="circuit-lessons-title">
        <h2 id="circuit-lessons-title" className="tours-section-title">
          Circuit projects: wire it, break it, fix it
        </h2>
        <p className="tours-intro">
          Each lesson loads a circuit around a simulated Uno, often with a mistake in it. Follow the
          steps, fix the wiring or values, and the lesson checks the live simulation before you move
          on.
        </p>
        <ol className="tour-list">
          {circuitLessons.map((l) => (
            <li key={l.id}>
              <h3>
                <Link to={circuitLessonHref(l)}>{l.title}</Link>
              </h3>
              <p>{l.summary}</p>
              <p className="muted">
                {l.steps.length} steps
                {l.status === 'draft' ? ', draft' : ''}
                {finished.has(l.id) ? ', finished in this browser' : ''}
              </p>
            </li>
          ))}
        </ol>
      </section>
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
