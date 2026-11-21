/**
 * The prompt every answer provider receives, and the check every answer must pass before it is
 * shown: it has to cite at least one of the passages it was given, by number.
 */
import type { AskPassage } from '../../schemas/ask';

/** The model writes exactly this when the passages don't answer the question. */
export const NOT_COVERED = 'NOT_IN_PASSAGES';

export const SYSTEM_PROMPT = `You answer questions about the Arduino Uno board and its ATmega328P microcontroller for people learning electronics.

Use only the numbered datasheet passages in the user's message. Do not add facts from memory.
After each sentence that uses a passage, cite it by number in square brackets, like [1] or [2, 3].
If the passages do not contain the answer, reply with exactly ${NOT_COVERED} and nothing else.
Write at most 150 words in plain sentences, without headings or lists. Do not mention the passages or these rules.`;

export type ChatMessage = { role: 'system' | 'user'; content: string };

export function buildMessages(
  question: string,
  passages: AskPassage[],
  titles: Map<string, string>,
): ChatMessage[] {
  const blocks = passages.map((p, i) => {
    const where = [titles.get(p.doc) ?? p.doc, `page ${p.page}`, p.section]
      .filter(Boolean)
      .join(', ');
    return `[${i + 1}] ${where}\n${p.text}`;
  });
  return [
    { role: 'system', content: SYSTEM_PROMPT },
    {
      role: 'user',
      content: `Passages:\n\n${blocks.join('\n\n')}\n\nQuestion: ${question.trim()}`,
    },
  ];
}

export type CheckedAnswer = {
  /** The answer with any citation to a passage that doesn't exist removed. */
  text: string;
  /** Passage numbers (1-based) the answer cites. */
  cited: number[];
  /** True when the model said the passages don't cover the question. */
  notCovered: boolean;
  /** Safe to show: not "not covered", and at least one valid citation. */
  ok: boolean;
};

const MARKER = /\s*\[(\d+(?:\s*,\s*\d+)*)\]/g;

export function checkAnswer(raw: string, passageCount: number): CheckedAnswer {
  const notCovered = raw.includes(NOT_COVERED);
  const cited = new Set<number>();
  const text = raw
    .replace(MARKER, (_, nums: string) => {
      const valid = nums
        .split(',')
        .map((n) => Number(n.trim()))
        .filter((n) => Number.isInteger(n) && n >= 1 && n <= passageCount);
      valid.forEach((n) => cited.add(n));
      return valid.length ? ` [${[...new Set(valid)].join(', ')}]` : '';
    })
    .trim();
  const list = [...cited].sort((a, b) => a - b);
  return { text, cited: list, notCovered, ok: !notCovered && list.length > 0 };
}
