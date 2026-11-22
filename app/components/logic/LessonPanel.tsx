import { useState } from 'react';
import { Link } from 'react-router';
import { PASSES_NEEDED, type Lesson } from '../../lib/logic/lessons/content';
import type { Citation } from '../../schemas';
import { CardBody, CodeText } from '../mcu/CardBody';

/**
 * A build-the-peripheral lesson: its steps one at a time, hints one by one, the solution on
 * request, and progress towards "Done".
 */
export function LessonPanel({
  lesson,
  passes,
  onShowSolution,
  onOpenCitation,
}: {
  lesson: Lesson;
  passes: number[];
  onShowSolution: () => void;
  onOpenCitation: (c: Citation) => void;
}) {
  const [stepNo, setStepNo] = useState(0);
  const [hints, setHints] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const step = lesson.steps[stepNo]!;
  const needed = PASSES_NEEDED[lesson.kind];
  const done = passes.length >= needed;

  return (
    <section className="logic-card lesson-panel" aria-labelledby="lesson-title">
      <p className="part-kind">
        Lesson: {lesson.block.name}
        {done ? ', done' : ''}
      </p>
      <h2 id="lesson-title">{lesson.title}</h2>
      <p className="part-summary">{lesson.summary}</p>
      <p className={`lesson-progress${done ? ' done' : ''}`} role="status">
        {done
          ? 'Done: your module matches the real block.'
          : needed > 1
            ? `${passes.length} of ${needed} matching windows.`
            : 'Not matched yet.'}
      </p>

      <div className="lesson-step">
        <p className="muted">
          Step {stepNo + 1} of {lesson.steps.length}
        </p>
        <h3>{step.title}</h3>
        <CardBody body={step.body} citations={step.citations} onOpenCitation={onOpenCitation} />
        <div className="run-buttons lesson-nav">
          <button type="button" disabled={stepNo === 0} onClick={() => setStepNo(stepNo - 1)}>
            Back
          </button>
          <button
            type="button"
            className="run-primary"
            disabled={stepNo === lesson.steps.length - 1}
            onClick={() => setStepNo(stepNo + 1)}
          >
            Next
          </button>
        </div>
      </div>

      <h3>Hints</h3>
      {hints > 0 && (
        <ol className="lesson-hints">
          {lesson.hints.slice(0, hints).map((h) => (
            <li key={h}>
              <CodeText text={h} />
            </li>
          ))}
        </ol>
      )}
      {hints < lesson.hints.length && (
        <button type="button" className="button-secondary" onClick={() => setHints(hints + 1)}>
          {hints === 0 ? 'Show a hint' : 'Show another hint'} ({hints + 1} of {lesson.hints.length})
        </button>
      )}

      <h3>Solution</h3>
      {confirming ? (
        <div
          className="lesson-confirm"
          role="group"
          aria-label="Replace your code with the solution?"
        >
          <p>Replace your code with the solution? Your version is not kept.</p>
          <div className="run-buttons">
            <button
              type="button"
              className="run-primary"
              onClick={() => {
                setConfirming(false);
                onShowSolution();
              }}
            >
              Replace it
            </button>
            <button type="button" onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="button-secondary" onClick={() => setConfirming(true)}>
          Show a solution
        </button>
      )}

      <h3>On the chip</h3>
      <p>
        <Link
          className="inline-link"
          to={`/mcu/chip/${lesson.block.chip}?block=${lesson.block.id}`}
        >
          {lesson.block.name} in the chip explorer
        </Link>
      </p>
      <p>
        <Link className="inline-link" to={`/mcu?sketch=${lesson.sketch}`}>
          The demo on the board
        </Link>
      </p>
    </section>
  );
}
