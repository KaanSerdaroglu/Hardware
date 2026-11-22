/// <reference lib="webworker" />
import { runYosys } from '@yowasp/yosys';
import { synthesize, type RunYosys } from './synth';
import type { YosysRequest, YosysResponse } from './yosysProtocol';

const post = (m: YosysResponse) => (self as DedicatedWorkerGlobalScope).postMessage(m);

/** Fetches Yosys's WebAssembly and data files once, reporting how far it has got. */
let ready: Promise<void> | null = null;
function prepare() {
  ready ??= Promise.resolve(
    runYosys(
      ['-V'],
      {},
      {
        stdout: () => {},
        stderr: () => {},
        fetchProgress: ({ doneLength, totalLength }) =>
          post({ type: 'progress', done: doneLength, total: totalLength }),
      },
    ),
  ).then(
    () => post({ type: 'ready' }),
    (e: unknown) => {
      ready = null;
      post({ type: 'failed', message: e instanceof Error ? e.message : String(e) });
    },
  );
  return ready;
}

self.onmessage = async (e: MessageEvent<YosysRequest>) => {
  const m = e.data;
  if (m.type === 'prepare') await prepare();
  else if (m.type === 'build') {
    await prepare();
    post({ type: 'built', id: m.id, result: await synthesize(runYosys as RunYosys, m.source) });
  }
};
