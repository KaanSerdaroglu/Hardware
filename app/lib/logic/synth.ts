import { yosys2digitaljs } from 'yosys2digitaljs/core';

/** The Yosys passes, the same flow yosys2digitaljs uses, plus `check` for driver conflicts and loops. */
export const YOSYS_SCRIPT = [
  'read_verilog -sv top.v',
  'hierarchy -check -auto-top',
  'proc',
  'opt_clean',
  'check',
  'opt',
  'fsm',
  'memory -nomap',
  'wreduce -memx',
  'opt -full',
  'write_json -compat-int out.json',
].join('; ');

/** What `@yowasp/yosys`'s runYosys looks like; injected so tests can run it in Node. */
export type RunYosys = (
  args: string[],
  files: Record<string, string>,
  options: { stdout: (b: Uint8Array | null) => void; stderr: (b: Uint8Array | null) => void },
) => Promise<Record<string, unknown>>;

export type DigitalJsCircuit = ReturnType<typeof yosys2digitaljs>;

export type SynthResult =
  | { ok: true; circuit: DigitalJsCircuit; top: string; log: string; ms: number }
  | {
      ok: false;
      log: string;
      ms: number;
      /** Why the circuit could not be made, when Yosys itself succeeded. */ reason?: string;
    };

/** Yosys colours its messages for a terminal; the app shows plain text. */
export const stripAnsi = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, ''); // eslint-disable-line no-control-regex

/** Verilog → Yosys netlist → a DigitalJS circuit. Never throws: a failure returns Yosys's log. */
export async function synthesize(runYosys: RunYosys, source: string): Promise<SynthResult> {
  const t0 = performance.now();
  let log = '';
  const decoder = new TextDecoder();
  const sink = (b: Uint8Array | null) => {
    if (b) log += decoder.decode(b, { stream: true });
  };
  try {
    const out = await runYosys(
      ['-q', '-p', YOSYS_SCRIPT],
      { 'top.v': source },
      { stdout: sink, stderr: sink },
    );
    const raw = out['out.json'];
    const text = typeof raw === 'string' ? raw : decoder.decode(raw as Uint8Array);
    const netlist = JSON.parse(text) as Parameters<typeof yosys2digitaljs>[0] & {
      modules: Record<string, { attributes?: Record<string, unknown> }>;
    };
    const top =
      Object.entries(netlist.modules).find(([, m]) => m.attributes?.top)?.[0] ??
      Object.keys(netlist.modules)[0] ??
      '';
    const circuit = yosys2digitaljs(netlist);
    return { ok: true, circuit, top, log: stripAnsi(log), ms: performance.now() - t0 };
  } catch (e) {
    // Yosys reports its own errors in the log; anything else is the converter refusing the netlist.
    const failedInYosys = /ERROR:/.test(stripAnsi(log)) || /Exited with status/.test(String(e));
    return {
      ok: false,
      log: stripAnsi(log),
      ms: performance.now() - t0,
      ...(failedInYosys ? {} : { reason: e instanceof Error ? e.message : String(e) }),
    };
  }
}
