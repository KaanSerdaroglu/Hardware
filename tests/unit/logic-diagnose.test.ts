// @vitest-environment node
import { runYosys } from '@yowasp/yosys';
import { describe, expect, test } from 'vitest';
import { diagnose, type MessageId } from '../../app/lib/logic/diagnose';
import { synthesize, type RunYosys } from '../../app/lib/logic/synth';

/** Each mistake, built by the real Yosys: the message the lab should show and the line it marks. */
const CASES: [string, string, MessageId | null, number | undefined, boolean][] = [
  // name, source, message, line, builds?
  [
    'missing semicolon before endmodule',
    'module m(input a, output y);\n  assign y = a\nendmodule',
    'missing-semicolon',
    2,
    false,
  ],
  [
    'missing semicolon after the port list',
    'module m(input a, output y)\n  assign y = a;\nendmodule',
    'missing-semicolon',
    1,
    false,
  ],
  [
    'missing endmodule',
    'module m(input a, output y);\n  assign y = a;\n',
    'unexpected-end',
    3,
    false,
  ],
  [
    'keyword as a name',
    'module m(input a, output reg);\n  assign reg = a;\nendmodule',
    'syntax',
    1,
    false,
  ],
  [
    'undeclared signal',
    'module m(input a, output y);\n  assign y = a & b;\nendmodule',
    'undeclared',
    2,
    true,
  ],
  [
    'unknown module',
    'module m(input a, output y);\n  foo u(.a(a), .y(y));\nendmodule',
    'unknown-module',
    2,
    false,
  ],
  [
    'two drivers',
    'module m(input a, input b, output y);\n  assign y = a;\n  assign y = b;\nendmodule',
    'multiple-drivers',
    3,
    false,
  ],
  [
    'a register driven from two always blocks',
    'module m(input clk, input a, output reg y);\n  always @(posedge clk) y <= a;\n  always @(*) y = ~a;\nendmodule',
    'multiple-drivers',
    3,
    false,
  ],
  [
    'logic loop',
    'module m(input a, output y);\n  wire x;\n  assign x = ~x & a;\n  assign y = x;\nendmodule',
    'logic-loop',
    3,
    true,
  ],
  [
    'latch',
    'module m(input en, input d, output reg q);\n  always @(*)\n    if (en) q = d;\nendmodule',
    'latch',
    2,
    true,
  ],
  [
    'test bench code',
    'module m(output reg y);\n  initial begin y = 0; #5 y = 1; end\nendmodule',
    'testbench',
    2,
    true,
  ],
  [
    '= in a clocked block',
    'module m(input clk, input d, output reg q);\n  always @(posedge clk) begin\n    q = d;\n  end\nendmodule',
    'blocking-in-clocked',
    3,
    true,
  ],
  [
    'wire assigned in a block (Yosys words only)',
    'module m(input a, output y);\n  always @(*) y = a;\nendmodule',
    null,
    2,
    true,
  ],
];

describe('plain-English messages for common mistakes', { timeout: 60_000 }, () => {
  for (const [name, source, message, line, builds] of CASES)
    test(name, async () => {
      const r = await synthesize(runYosys as RunYosys, source);
      expect(r.ok, r.log).toBe(builds);
      const d = diagnose(source, r.log, r.ok ? { top: r.top } : { reason: r.reason });
      expect(d.length, JSON.stringify(d)).toBeGreaterThan(0);
      expect(d[0]!.message ?? null, JSON.stringify(d)).toBe(message);
      expect(d[0]!.line, JSON.stringify(d)).toBe(line);
      expect(d[0]!.text.length).toBeGreaterThan(0);
    });

  test('the starters build without any message', async () => {
    const { readFileSync } = await import('node:fs');
    for (const id of ['gates', 'mux', 'adder', 'counter', 'traffic']) {
      const source = readFileSync(`content/logic/starters/${id}.v`, 'utf8');
      const r = await synthesize(runYosys as RunYosys, source);
      expect(diagnose(source, r.log, r.ok ? { top: r.top } : {}), id).toEqual([]);
    }
  });

  test('a file with two modules says which one is shown', async () => {
    const source =
      'module inv(input a, output y);\n  assign y = ~a;\nendmodule\nmodule top(input a, output y);\n  inv u(.a(a), .y(y));\nendmodule';
    const r = await synthesize(runYosys as RunYosys, source);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.top).toBe('top');
    expect(diagnose(source, r.log, { top: r.top })).toMatchObject([{ severity: 'note', line: 4 }]);
  });
});
