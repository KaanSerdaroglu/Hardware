import { useSearchParams } from 'react-router';

/** Keys that describe the simulation rather than the selection, so a new selection keeps them. */
const KEEP = ['sketch'] as const;

/** `next` plus the simulation keys of `prev`: a new selection that doesn't stop the demo. */
export function keepSim(prev: URLSearchParams, next: Record<string, string>): URLSearchParams {
  const out = new URLSearchParams(next);
  for (const key of KEEP) {
    const v = prev.get(key);
    if (v && !out.has(key)) out.set(key, v);
  }
  return out;
}

/** Adds the running demo to a link inside the lab: "/mcu/chip/atmega328p" → "…?sketch=blink". */
export function useSimLink() {
  const [params] = useSearchParams();
  const sketch = params.get('sketch');
  return (path: string) => {
    if (!sketch) return path;
    return `${path}${path.includes('?') ? '&' : '?'}sketch=${encodeURIComponent(sketch)}`;
  };
}
