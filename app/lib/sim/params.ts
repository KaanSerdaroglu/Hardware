import { useSearchParams } from 'react-router';

/** Keys that describe the simulation rather than the selection, so a new selection keeps them. */
const KEEP = ['sketch', 'tour', 'step'] as const;

/** `next` plus the simulation keys of `prev`: a new selection that doesn't stop the demo. */
export function keepSim(prev: URLSearchParams, next: Record<string, string>): URLSearchParams {
  const out = new URLSearchParams(next);
  for (const key of KEEP) {
    const v = prev.get(key);
    if (v && !out.has(key)) out.set(key, v);
  }
  return out;
}

/**
 * Adds the running demo and the open tour to a link inside the lab:
 * "/mcu/chip/atmega328p" → "…?sketch=blink&tour=blink&step=3".
 */
export function useSimLink() {
  const [params] = useSearchParams();
  return (path: string) => {
    const [base, query = ''] = path.split('?');
    const next = keepSim(params, Object.fromEntries(new URLSearchParams(query)));
    const q = next.toString();
    return q ? `${base}?${q}` : base!;
  };
}
