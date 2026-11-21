import { describe, expect, it } from 'vitest';
import { buildMessages, checkAnswer, NOT_COVERED } from '../../app/lib/ask/answer';
import { truncateSingle } from '../../app/lib/ask/encoder';
import { keywordSearch, tokenize, type KeywordIndex } from '../../app/lib/ask/keywords';
import { readSse } from '../../app/lib/ask/providers/openai';
import { denseSearch, fuse, parseVectors } from '../../app/lib/ask/vectors';

describe('keyword search', () => {
  it('keeps register and pin names whole and drops filler words', () => {
    expect(tokenize('What is OCR1A on PB5, and the µ-sized 5 V?')).toEqual([
      'ocr1a',
      'pb5',
      'sized',
      '5',
    ]);
  });

  // Built the way tools/ask/keywords.py builds it.
  const index: KeywordIndex = {
    k1: 1.2,
    b: 0.75,
    count: 3,
    avgLength: 3,
    lengths: [2, 3, 4],
    terms: { adc: [0, 1, 2, 2], pb5: [1, 1], sck: [1, 1, 2, 1], reference: [2, 1] },
  };

  it('ranks by BM25, breaking ties by passage order', () => {
    const ranked = keywordSearch(index, 'Which pin is SCK, PB5?', 5);
    expect(ranked.map(([i]) => i)).toEqual([1, 2]);
    expect(ranked[0]![1]).toBeGreaterThan(ranked[1]![1]);
  });

  it('ignores unknown words and inherited object keys', () => {
    expect(keywordSearch(index, 'constructor toString', 5)).toEqual([]);
  });
});

describe('vectors and fusion', () => {
  it('reads scales then int8 values and ranks by similarity', () => {
    const buf = new ArrayBuffer(2 * 4 + 2 * 2);
    const view = new DataView(buf);
    view.setFloat32(0, 0.01, true);
    view.setFloat32(4, 0.01, true);
    new Int8Array(buf, 8).set([100, 0, 0, 100]);
    const v = parseVectors(buf, 2, 2);
    const ranked = denseSearch(v, Float32Array.from([0, 1]), 2);
    expect(ranked.map(([i]) => i)).toEqual([1, 0]);
    expect(ranked[0]![1]).toBeCloseTo(1, 5);
  });

  it('rejects a vectors file of the wrong size', () => {
    expect(() => parseVectors(new ArrayBuffer(10), 2, 2)).toThrow(/expected 12/);
  });

  it('merges rankings with reciprocal rank fusion', () => {
    const a: [number, number][] = [
      [5, 9],
      [7, 8],
    ];
    const b: [number, number][] = [
      [7, 3],
      [9, 2],
    ];
    // 7 is in both lists, so it wins; 5 and 9 tie on rank 1 vs 2 → 5 (rank 1) first.
    expect(fuse([a, b], 60, 10)).toEqual([7, 5, 9]);
  });
});

describe('truncation', () => {
  it('keeps the final special token when cutting', () => {
    expect(truncateSingle({ ids: [101, 1, 2, 3, 102], typeIds: [0, 0, 0, 0, 0] }, 4)).toEqual({
      ids: [101, 1, 2, 102],
      typeIds: [0, 0, 0, 0],
    });
  });
});

describe('answers', () => {
  const passages = [
    {
      id: 'a',
      doc: 'atmega328p',
      page: 2,
      section: 'Features',
      text: 'Operating Voltage: 1.8 - 5.5V',
    },
    { id: 'b', doc: 'atmega328p', page: 14, section: '', text: 'AREF is the analog reference pin' },
  ];

  it('numbers the passages with their document and page', () => {
    const [system, user] = buildMessages(
      'What voltage?',
      passages,
      new Map([['atmega328p', 'DS']]),
    );
    expect(system!.content).toContain(NOT_COVERED);
    expect(user!.content).toContain('[1] DS, page 2, Features\nOperating Voltage');
    expect(user!.content).toContain('[2] DS, page 14\nAREF');
    expect(user!.content.endsWith('Question: What voltage?')).toBe(true);
  });

  it('keeps valid citations and removes ones that point nowhere', () => {
    const a = checkAnswer('It runs from 1.8 to 5.5 V [1, 7]. AREF sets the range [2][9].', 2);
    expect(a.text).toBe('It runs from 1.8 to 5.5 V [1]. AREF sets the range [2].');
    expect(a.cited).toEqual([1, 2]);
    expect(a.ok).toBe(true);
  });

  it('refuses answers without a valid citation, or that say the passages do not cover it', () => {
    expect(checkAnswer('It runs at 5 V.', 2).ok).toBe(false);
    expect(checkAnswer('It runs at 5 V [4].', 2).ok).toBe(false);
    const none = checkAnswer(NOT_COVERED, 2);
    expect(none.notCovered).toBe(true);
    expect(none.ok).toBe(false);
  });
});

describe('OpenAI-compatible streaming', () => {
  it('collects text deltas across chunk boundaries and stops at [DONE]', async () => {
    const parts = [
      'data: {"choices":[{"delta":{"content":"Hel"}}]}\n\ndata: {"choi',
      'ces":[{"delta":{"content":"lo"}}]}\n\n: keep-alive\n\ndata: [DONE]\n\n',
      'data: {"choices":[{"delta":{"content":"ignored"}}]}\n\n',
    ];
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        for (const p of parts) c.enqueue(new TextEncoder().encode(p));
        c.close();
      },
    });
    const seen: string[] = [];
    expect(await readSse(body, (d) => seen.push(d))).toBe('Hello');
    expect(seen).toEqual(['Hel', 'lo']);
  });
});
