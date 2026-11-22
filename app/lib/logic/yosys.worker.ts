/// <reference lib="webworker" />
import { runYosys } from '@yowasp/yosys';
import { ice40Script } from '../fpga/flow';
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
  } else if (m.type === 'ice40') {
    await prepare();
    let log = '';
    const decode = new TextDecoder();
    const keep = (b: Uint8Array | null) => {
      if (b) log += decode.decode(b);
    };
    try {
      const files = (await runYosys(
        ['-q', '-p', ice40Script(m.top)],
        { 'top.v': m.source },
        { stdout: keep, stderr: keep },
      )) as Record<string, unknown>;
      const out = files['out.json'];
      post({
        type: 'ice40',
        id: m.id,
        json: typeof out === 'string' ? out : out ? decode.decode(out as Uint8Array) : null,
        log,
      });
    } catch {
      post({ type: 'ice40', id: m.id, json: null, log });
    }
  }
};
