/**
 * Validates everything under content/ and exits non-zero on any problem.
 * Run with: npm run check:content
 */
import { resolve } from 'node:path';
import { validateContent } from './lib/validate-content';

const root = resolve(process.argv[2] ?? 'content');
const { errors, counts } = validateContent(root);

console.log(
  `Checked ${counts.datasheets} datasheets, ${counts.boards} boards, ${counts.parts} part cards, ${counts.chips} chips, ${counts.lessons} lessons.`,
);
if (errors.length) {
  console.error(`\n${errors.length} problem(s):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log('Content OK.');
