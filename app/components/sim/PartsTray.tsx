import { useEffect, useRef, type JSX } from 'react';
// Only these three parts are registered as custom elements, so only they reach the bundle.
import '@wokwi/elements/dist/esm/led-element.js';
import '@wokwi/elements/dist/esm/pushbutton-element.js';
import '@wokwi/elements/dist/esm/potentiometer-element.js';
import { analogChannel, chipPinOf } from '../../lib/sim/unoPins';
import { useLab } from '../../lib/lab';
import { wiredDemo } from '../../lib/sketches';
import type { SketchPart } from '../../schemas';
import { useSim, useSimPins, useSimStatus } from './simContext';

/** Wokwi's parts are custom elements; their state is set as properties through a ref. */
type WokwiElement = HTMLElement & Record<string, unknown>;

function Led({ part }: { part: SketchPart }) {
  const ref = useRef<WokwiElement>(null);
  const pins = useSimPins();
  const pin = pins.get(chipPinOf.get(part.pin) ?? '');
  const brightness = pin?.mode === 'output' ? pin.duty : 0;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.value = brightness > 0.01;
    el.brightness = brightness;
  }, [brightness]);
  return <wokwi-led ref={ref} color="red" aria-hidden="true" />;
}

function Button({ part }: { part: SketchPart }) {
  const ref = useRef<WokwiElement>(null);
  const sim = useSim();
  const pin = chipPinOf.get(part.pin);
  useEffect(() => {
    const el = ref.current;
    if (!el || !pin) return;
    // The button connects the pin to ground while pressed; released, it lets go of the pin.
    const press = () => sim.setInput(pin, false);
    const release = () => sim.setInput(pin, undefined);
    el.addEventListener('button-press', press);
    el.addEventListener('button-release', release);
    return () => {
      el.removeEventListener('button-press', press);
      el.removeEventListener('button-release', release);
    };
  }, [sim, pin]);
  return <wokwi-pushbutton ref={ref} color="red" aria-label={part.label} />;
}

function Potentiometer({ part }: { part: SketchPart }) {
  const ref = useRef<WokwiElement>(null);
  const sim = useSim();
  const channel = analogChannel(part.pin);
  useEffect(() => {
    const el = ref.current;
    if (!el || channel === undefined) return;
    // The wiper divides the 5 V supply: 0..1023 on the knob is 0..5 V on the pin.
    const set = () => sim.setAnalog(channel, (Number(el.value) / 1023) * 5);
    // Show the voltage the session already has; the knob only changes it.
    el.value = Math.round(((sim.analog.get(channel) ?? 0) / 5) * 1023);
    el.addEventListener('input', set);
    return () => el.removeEventListener('input', set);
  }, [sim, channel]);
  return <wokwi-potentiometer ref={ref} aria-label={part.label} />;
}

const PART: Record<SketchPart['type'], (p: { part: SketchPart }) => JSX.Element> = {
  led: Led,
  pushbutton: Button,
  potentiometer: Potentiometer,
};

/** The demo's external parts, beside the board, each labelled with the pin it is wired to. */
export function PartsTray() {
  const status = useSimStatus();
  const { sketchById } = useLab();
  const sketch = wiredDemo(status.source, sketchById);
  if (!sketch?.parts.length) return null;
  return (
    <ul className="parts-tray" aria-label="Parts wired to the board">
      {sketch.parts.map((part) => {
        const Part = PART[part.type];
        return (
          <li key={`${part.type}-${part.pin}`}>
            <Part part={part} />
            <span className="parts-tray-label">
              {part.label.replace(part.pin, '')}
              <span className="mono">{part.pin}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
