import type { FromWorker, ToWorker } from '../../app/lib/sim/protocol';
import { getChip } from '../../app/lib/chips';
import { SimSession } from '../../app/lib/sim/session';
import { Trace } from '../../app/lib/sim/trace';

/**
 * Stands in for the simulator worker in jsdom tests: records what the page sends, and lets a
 * test push frames back as if the simulator had produced them.
 */
export class FakeWorker {
  sent: ToWorker[] = [];
  onmessage: ((e: MessageEvent<FromWorker>) => void) | null = null;
  postMessage(message: ToWorker) {
    this.sent.push(message);
  }
  terminate() {}
  emit(message: FromWorker) {
    this.onmessage?.({ data: message } as MessageEvent<FromWorker>);
  }
}

export function fakeSession() {
  const worker = new FakeWorker();
  const session = new SimSession(
    () => worker as unknown as Worker,
    new Trace(getChip('atmega328p')!),
  );
  return { session, worker };
}
