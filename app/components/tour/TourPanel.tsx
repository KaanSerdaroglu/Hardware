import { useEffect, useRef } from 'react';
import type { Citation } from '../../schemas';
import { CardBody } from '../mcu/CardBody';
import { useTour } from './tourContext';

/** The open tour in the right-hand panel: the step's text, its sources, and the controls. */
export function TourPanel({ onOpenCitation }: { onOpenCitation: (c: Citation) => void }) {
  const t = useTour();
  const heading = useRef<HTMLHeadingElement>(null);
  const stepKey = t ? `${t.tour.id}:${t.step.id}` : '';

  // Move focus to the new step's title, so keyboard and screen-reader users follow along.
  useEffect(() => {
    heading.current?.focus();
  }, [stepKey]);

  if (!t) return null;
  const { tour, step, stepNumber, busy, waitDone } = t;
  const last = stepNumber === tour.steps.length;

  return (
    <article className="part-card tour-panel" aria-labelledby="tour-step-title">
      <header>
        <p className="part-kind">
          {tour.title} tour, step {stepNumber} of {tour.steps.length}
        </p>
        <h2 id="tour-step-title" ref={heading} tabIndex={-1}>
          {step.title}
        </h2>
        <div
          className="tour-progress"
          role="progressbar"
          aria-label="Tour progress"
          aria-valuemin={1}
          aria-valuemax={tour.steps.length}
          aria-valuenow={stepNumber}
        >
          <span style={{ width: `${(stepNumber / tour.steps.length) * 100}%` }} />
        </div>
      </header>

      <p className="tour-status" aria-live="polite">
        {busy ?? (step.wait ? (waitDone ? 'Done. On to the next step.' : step.wait.prompt) : '')}
      </p>

      <CardBody body={step.body} citations={step.citations} onOpenCitation={onOpenCitation} />

      <div className="tour-controls">
        <button
          type="button"
          className="button-secondary"
          disabled={stepNumber === 1}
          onClick={t.back}
        >
          Back
        </button>
        {last ? (
          <button type="button" className="button-primary" onClick={t.exit}>
            Finish
          </button>
        ) : (
          <button
            type="button"
            className="button-primary"
            disabled={!!busy || !waitDone}
            onClick={t.next}
          >
            Next
          </button>
        )}
      </div>
      <p className="tour-links">
        <button type="button" className="inline-link" onClick={t.reapply} disabled={!!busy}>
          Back to this step
        </button>
        <button type="button" className="inline-link" onClick={t.exit}>
          Exit the tour
        </button>
      </p>
    </article>
  );
}
