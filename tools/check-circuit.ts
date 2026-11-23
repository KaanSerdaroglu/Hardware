import { mkdir, writeFile } from 'node:fs/promises';
import { electricalCases, integrationCases, uartCases } from './circuit/cases';
import { renderReport } from './circuit/report';

const cases = [...electricalCases(), ...uartCases(), ...integrationCases()];
const failed = cases.flatMap((c) =>
  c.checks
    .filter((k) => !k.passed)
    .map((k) => `${c.id}: ${k.label}: ${k.observed} (expected ${k.expected})`),
);
await mkdir('public/generated', { recursive: true });
await writeFile('public/generated/circuit-feasibility.html', renderReport(cases));
await writeFile('public/generated/circuit-feasibility.json', `${JSON.stringify(cases, null, 2)}\n`);
console.log(
  `${cases.length} circuit feasibility cases, ${cases.reduce((n, c) => n + c.checks.length, 0)} checks: ${failed.length ? 'FAILED' : 'passed'}.`,
);
for (const failure of failed) console.error(failure);
console.log('Visual report: public/generated/circuit-feasibility.html');
console.log('With npm run dev: http://localhost:5173/generated/circuit-feasibility.html');
if (failed.length) process.exitCode = 1;
