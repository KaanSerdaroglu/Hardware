import { useEffect, useRef, useState, type FormEvent } from 'react';
import { sketchById } from '../../lib/sketches';
import type { Citation } from '../../schemas';
import { Sources } from '../mcu/CardBody';
import { Segmented } from '../Segmented';
import { EventsPanel } from './EventsPanel';
import { LogicAnalyser } from './LogicAnalyser';
import { useSim, useSimStatus } from './simContext';

type Tab = 'serial' | 'code' | 'events' | 'analyser';

/**
 * The strip under the board: the serial monitor (what the sketch prints, and a box to send it
 * text) and the sketch's source code.
 */
export function SimStrip({ onOpenCitation }: { onOpenCitation: (c: Citation) => void }) {
  const sim = useSim();
  const status = useSimStatus();
  const [tab, setTab] = useState<Tab>('serial');
  const [open, setOpen] = useState(true);
  const [draft, setDraft] = useState('');
  const log = useRef<HTMLPreElement>(null);
  const sketch = status.source?.kind === 'demo' ? sketchById.get(status.source.id) : undefined;

  // Keep the newest output in view.
  useEffect(() => {
    const el = log.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [status.serial, tab, open]);

  if (!status.source) return null;

  const send = (e: FormEvent) => {
    e.preventDefault();
    sim.sendSerial(`${draft}\n`);
    setDraft('');
  };

  return (
    <section
      className={`sim-strip${open ? '' : ' closed'}`}
      aria-label="Serial monitor, code, events and logic analyser"
    >
      <div className="sim-strip-bar">
        <Segmented
          label="Show"
          options={[
            { value: 'serial', label: 'Serial monitor' },
            { value: 'code', label: 'Code' },
            { value: 'events', label: 'Events' },
            { value: 'analyser', label: 'Logic analyser' },
          ]}
          value={tab}
          onChange={(t) => {
            setTab(t);
            setOpen(true);
          }}
        />
        <button
          type="button"
          className="inline-link"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? 'Hide' : 'Show'}
        </button>
      </div>

      {open && tab === 'serial' && (
        <div className="sim-serial">
          <pre ref={log} className="sim-serial-log" aria-label="Serial output" tabIndex={0}>
            {status.serial || <span className="muted">Nothing received yet (9600 baud).</span>}
          </pre>
          <form className="sim-serial-send" onSubmit={send}>
            <label className="visually-hidden" htmlFor="serial-send">
              Send to the sketch
            </label>
            <input
              id="serial-send"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Type and press Enter to send"
              autoComplete="off"
            />
            <button type="submit">Send</button>
          </form>
        </div>
      )}

      {open && tab === 'code' && (
        <div className="sim-code">
          {sketch ? (
            <>
              <p className="sim-code-summary">{sketch.summary}</p>
              <ol className="sim-code-lines mono" aria-label={`Source of ${sketch.title}`}>
                {sketch.source
                  .replace(/\n$/, '')
                  .split('\n')
                  .map((line, i) => (
                    <li key={i}>{line || ' '}</li>
                  ))}
              </ol>
              <Sources citations={sketch.citations} onOpenCitation={onOpenCitation} />
            </>
          ) : (
            <p className="muted">
              No source code is available for{' '}
              {status.source.kind === 'file' ? status.source.name : 'this program'}: a .hex file
              only holds the compiled program.
            </p>
          )}
        </div>
      )}
      {open && tab === 'events' && <EventsPanel onOpenCitation={onOpenCitation} />}
      {open && tab === 'analyser' && <LogicAnalyser />}
    </section>
  );
}
