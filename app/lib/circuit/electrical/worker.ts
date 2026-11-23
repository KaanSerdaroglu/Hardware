import { CircuitRunner } from './runner';
import type { Command } from './types';

let runner: CircuitRunner | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let speed = 0.1;
const send = () => {
  if (runner) self.postMessage({ type: 'snapshot', snapshot: runner.snapshot() });
};
function cancel() {
  clearTimeout(timer);
  timer = undefined;
}
function tick() {
  timer = undefined;
  if (!runner?.running || !runner.uno) return;
  const deadline = performance.now() + 10;
  const target = runner.cycle + 16_000_000 * speed * 0.033;
  while (runner.running && runner.cycle < target && performance.now() < deadline)
    for (let i = 0; i < 32 && runner.running && runner.cycle < target; i++)
      if (!runner.step()) break;
  send();
  if (runner.running) timer = setTimeout(tick, 23);
}
self.onmessage = (event: MessageEvent<Command>) => {
  const m = event.data;
  try {
    switch (m.type) {
      case 'configure':
        cancel();
        runner ??= new CircuitRunner(m.project);
        runner.configure(m.project, m.revision, m.generation, m.reset, m.flash);
        break;
      case 'interact':
        runner?.interact(m.project, m.revision, m.generation);
        break;
      case 'button':
        runner?.button(m.id, m.pressed);
        break;
      case 'uart-send':
        runner?.uartSend(m.id, m.bytes);
        break;
      case 'uart-clear':
        runner?.uartClear(m.id);
        break;
      case 'pause':
        cancel();
        if (runner) {
          runner.running = false;
          if (m.generation !== undefined) runner.generation = m.generation;
        }
        break;
      case 'run':
        cancel();
        speed = m.speed;
        runner?.start();
        if (runner?.running) timer = setTimeout(tick, 0);
        break;
      case 'step': {
        cancel();
        if (!runner) break;
        runner.running = false;
        const target = runner.cycle + Math.max(1, Math.min(16000, m.cycles));
        const deadline = performance.now() + 100;
        while (runner.uno && runner.cycle < target && performance.now() < deadline)
          if (!runner.step()) break;
        // Partial bounded steps are visible through their actual cycle count.
        break;
      }
    }
    send();
  } catch (error) {
    cancel();
    if (runner) runner.running = false;
    self.postMessage({
      type: 'failure',
      generation: 'generation' in m ? m.generation : (runner?.generation ?? -1),
      message: error instanceof Error ? error.message : String(error),
    });
  }
};
