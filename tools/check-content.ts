/**
 * Validates everything under content/ and exits non-zero on any problem.
 * Run with: npm run check:content
 */
import { resolve } from 'node:path';
import { readDatasheetText } from './lib/datasheet-text';
import { validateContent } from './lib/validate-content';

const root = resolve(process.argv[2] ?? 'content');
// Quotes are checked against text from `npm run extract:datasheets` when it has been run.
const { errors, counts } = validateContent(root, {
  textOf: (id) => readDatasheetText(id, resolve(root, '..')),
});

console.log(
  `Checked ${counts.datasheets} datasheets, ${counts.boards} boards, ${counts.parts} part cards, ${counts.pins} pin cards, ${counts.chips} chips, ${counts.lessons} lessons, ${counts.circuitLessons} circuit lessons, ${counts.logicStarters} logic starters, ${counts.logicLessons} logic lessons, ${counts.askQuestions} Ask test questions, ${counts.sketches} sketches.`,
);
if (errors.length) {
  console.error(`\n${errors.length} problem(s):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log('Content OK.');
