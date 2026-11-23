import { useEffect, useRef, useState } from 'react';
import type { CircuitProject } from '../../schemas/circuit';
import type { CircuitLesson } from '../../schemas/circuitLesson';
import type { Citation } from '../../schemas';
import type { Snapshot } from '../../lib/circuit/electrical/types';
import type { CircuitSession } from '../../lib/circuit/session';
import { electricalExample, type Example } from '../../lib/circuit/electrical/examples';
import { evaluateCheck, saveFinished } from '../../lib/circuit/lessons';
import { getDatasheet, hostedUrl } from '../../lib/datasheets';
import { paragraphsOf } from '../../lib/citations';
import { CardBody } from '../mcu/CardBody';
import { ProfileReferences } from './ProfileReferences';

/** Hosted documents (Uno schematic and pinout) open at their page in a new tab. */
const openCitation = (c: Citation) => {
  const doc = getDatasheet(c.doc);
  if (doc) window.open(`${hostedUrl(doc)}#page=${c.page}`, '_blank', 'noopener');
};

/**
 * A guided circuit lesson. Each step may load a starting circuit; its checks describe the
 * exercise's goal against the live simulation and unlock Next once all have been met. These are
 * exercise expectations, not model diagnostics: those stay in the Simulation diagnostics panel.
 */
export function CircuitLessonPanel({
  lesson,
  index,
  project,
  snapshot,
  session,
  onStep,
  onExit,
  onSelect,
}: {
  lesson: CircuitLesson;
  index: number;
  project: CircuitProject;
  snapshot: Snapshot | null;
  session: CircuitSession;
  onStep: (index: number) => void;
  onExit: () => void;
  onSelect: (id: string) => void;
}) {
  const step = lesson.steps[index]!;
  const last = index === lesson.steps.length - 1;
  const [entry, setEntry] = useState(0);
  const applied = useRef('');
  const heading = useRef<HTMLHeadingElement>(null);
  const key = `${lesson.id}:${step.id}:${entry}`;

  // Entering a step (or "Back to this step") loads its circuit once and selects its part.
  useEffect(() => {
    if (applied.current === key) return;
    applied.current = key;
    if (step.load)
      session.edit((p) => Object.assign(p, electricalExample(step.load as Example)), true);
    if (step.select) onSelect(step.select);
    heading.current?.focus();
  }, [key, step, session, onSelect]);

  // Checks latch per step: a goal met once (a glow, a pressed button) stays met. After a load,
  // only snapshots of the newly loaded circuit (a later revision) count.
  const [latch, setLatch] = useState<{ key: string; since: number; met: boolean[] } | null>(null);
  const state =
    latch?.key === key
      ? latch
      : {
          key,
          since: step.load ? session.getSnapshot().revision + 1 : 0,
          met: step.checks.map(() => false),
        };
  const current = snapshot && snapshot.revision >= state.since ? snapshot : null;
  const results = step.checks.map((c) => evaluateCheck(c.check, project, current));
  const met = state.met.map((m, i) => m || results[i]!.pass);
  if (state !== latch || met.some((m, i) => m !== state.met[i])) setLatch({ ...state, met });
  const done = met.every(Boolean);
  const remaining = met.filter((m) => !m).length;

  return (
    <section className="circuit-lesson tour-panel" aria-labelledby="circuit-lesson-step">
      <p className="part-kind">
        {lesson.title} lesson, step {index + 1} of {lesson.steps.length}
        {lesson.status === 'draft' ? ' (draft content)' : ''}
      </p>
      <h2 id="circuit-lesson-step" ref={heading} tabIndex={-1}>
        {step.title}
      </h2>
      <div
        className="tour-progress"
        role="progressbar"
        aria-label="Lesson progress"
        aria-valuemin={1}
        aria-valuemax={lesson.steps.length}
        aria-valuenow={index + 1}
      >
        <span style={{ width: `${((index + 1) / lesson.steps.length) * 100}%` }} />
      </div>
      <p className="tour-status" aria-live="polite" data-testid="lesson-status">
        {step.checks.length === 0
          ? ''
          : done
            ? last
              ? 'Goal met. Finish the lesson when you are ready.'
              : 'Goal met. On to the next step.'
            : `${remaining} goal${remaining === 1 ? '' : 's'} still to meet.`}
      </p>
      {step.citations.length ? (
        <CardBody body={step.body} citations={step.citations} onOpenCitation={openCitation} />
      ) : (
        <div className="part-body">
          {paragraphsOf(step.body).map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
      )}
      {step.load && (
        <p className="circuit-muted">
          This step loaded the “{step.load}” circuit. Undo restores your previous draft.
        </p>
      )}
      {step.checks.length > 0 && (
        <ul className="circuit-lesson-checks" aria-label="Goals for this step">
          {step.checks.map((c, i) => (
            <li key={i} data-met={met[i] ? 'true' : 'false'}>
              <strong>{met[i] ? 'Met' : 'Not yet'}:</strong> {c.expect}{' '}
              <span className="circuit-muted">Now: {results[i]!.observed}.</span>
              {!met[i] && <span className="circuit-lesson-hint">Hint: {c.hint}</span>}
            </li>
          ))}
        </ul>
      )}
      {step.profiles.length > 0 && (
        <div className="circuit-references" aria-label="Model sources">
          <span className="circuit-muted">Model sources:</span>
          {step.profiles.map((p) => (
            <ProfileReferences key={p} source={p} />
          ))}
        </div>
      )}
      <div className="tour-controls">
        <button
          type="button"
          className="button-secondary"
          disabled={index === 0}
          onClick={() => onStep(index - 1)}
        >
          Back
        </button>
        {last ? (
          <button
            type="button"
            className="button-primary"
            disabled={!done}
            onClick={() => {
              saveFinished(lesson.id);
              onExit();
            }}
          >
            Finish
          </button>
        ) : (
          <button
            type="button"
            className="button-primary"
            disabled={!done}
            onClick={() => onStep(index + 1)}
          >
            Next
          </button>
        )}
      </div>
      <p className="tour-links">
        <button type="button" className="inline-link" onClick={() => setEntry((n) => n + 1)}>
          Back to this step
        </button>
        <button type="button" className="inline-link" onClick={onExit}>
          Exit the lesson
        </button>
      </p>
    </section>
  );
}
