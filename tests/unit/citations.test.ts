import { describe, expect, it } from 'vitest';
import { citesIn, keepUnits, paragraphsOf, piecesOf } from '../../app/lib/citations';
import { findQuoteSpans } from '../../app/lib/quoteMatch';

describe('card citations', () => {
  it('splits a body into paragraphs, joining wrapped lines', () => {
    expect(paragraphsOf('One\nline [1].\n\n  Two [2].\n')).toEqual(['One line [1].', 'Two [2].']);
  });

  it('turns markers into citation pieces and keeps the text around them', () => {
    expect(piecesOf('Runs at 16 MHz [1, 3]. Done [2].')).toEqual([
      { text: 'Runs at 16 MHz' },
      { cites: [1, 3] },
      { text: '. Done' },
      { cites: [2] },
      { text: '.' },
    ]);
    expect(citesIn('No markers here.')).toEqual([]);
  });
});

describe('keepUnits', () => {
  it('joins numbers to their units with a non-breaking space', () => {
    expect(keepUnits('5 V at 16 MHz, 1 kΩ, 100 nF, 32 KB')).toBe(
      '5\u00a0V at 16\u00a0MHz, 1\u00a0kΩ, 100\u00a0nF, 32\u00a0KB',
    );
  });

  it('leaves ordinary words alone', () => {
    expect(keepUnits('pin 13 and 2 Volts, 3 Apples')).toBe('pin 13 and 2 Volts, 3 Apples');
  });
});

describe('findQuoteSpans', () => {
  it('finds a quote split across text runs, ignoring case, spacing and hyphenation', () => {
    const runs = ['Port B is an 8-bit bi-', 'directional I/O port', 'with internal pull-up'];
    expect(findQuoteSpans(runs, 'bi-directional I/O port with')).toEqual([0, 1, 2]);
  });

  it('marks every occurrence and nothing when absent', () => {
    expect(findQuoteSpans(['GND', 'VIN', 'GND'], 'GND')).toEqual([0, 2]);
    expect(findQuoteSpans(['GND'], 'AREF')).toEqual([]);
  });
});
