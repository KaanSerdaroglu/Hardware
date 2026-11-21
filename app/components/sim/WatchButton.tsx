import { MAX_WATCHED } from '../../lib/sim/session';
import { useSim, useSimStatus } from './simContext';

/** "Add to logic analyser" on a pin card, while a sketch is loaded. */
export function WatchButton({ pin }: { pin: string }) {
  const sim = useSim();
  const { source, watched } = useSimStatus();
  if (!source) return null;
  const on = watched.includes(pin);
  const full = !on && watched.length >= MAX_WATCHED;
  return (
    <p className="watch-pin">
      <button
        type="button"
        className="button-secondary"
        disabled={full}
        onClick={() => (on ? sim.unwatch(pin) : sim.watch(pin))}
      >
        {on ? 'Remove from logic analyser' : 'Add to logic analyser'}
      </button>
      {full && <span className="muted"> The logic analyser shows {MAX_WATCHED} pins at most.</span>}
    </p>
  );
}
