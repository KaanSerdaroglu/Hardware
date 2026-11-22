/// <reference lib="webworker" />
// nextpnr places and routes a design for the iCE40 HX1K here, off the page's main thread.
import { runNextpnrIce40 } from '@yowasp/nextpnr-ice40';
import { NEXTPNR_ARGS, readPlacement } from './flow';
import type { FpgaRequest, FpgaResponse } from './protocol';

const post = (m: FpgaResponse) => (self as DedicatedWorkerGlobalScope).postMessage(m);
const decode = new TextDecoder();
const text = (v: unknown) =>
  typeof v === 'string' ? v : v instanceof Uint8Array ? decode.decode(v) : '';

self.onmessage = async (e: MessageEvent<FpgaRequest>) => {
  const m = e.data;
  let log = '';
  const keep = (b: Uint8Array | null) => {
    if (b) log += decode.decode(b);
  };
  try {
    const files = (await runNextpnrIce40(
      NEXTPNR_ARGS,
      { 'in.json': m.json },
      {
        stdout: keep,
        stderr: keep,
        // The first run downloads nextpnr and the HX1K's chip database.
        fetchProgress: ({ doneLength, totalLength }) =>
          post({ type: 'progress', done: doneLength, total: totalLength }),
      },
    )) as Record<string, unknown>;
    const placement = readPlacement(text(files['report.json']), text(files['out.json']));
    post({ type: 'placed', id: m.id, placement, log });
  } catch (err) {
    // nextpnr's own messages (in the log) say what went wrong; anything else is added to them.
    const exit = err as { code?: number; message?: string };
    if (exit.code === undefined) log += `\n${exit.message ?? String(err)}`;
    post({ type: 'placed', id: m.id, placement: null, log });
  }
};
