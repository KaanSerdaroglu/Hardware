import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AskPassage } from '../../app/schemas';

const passages: AskPassage[] = [
  {
    id: 'arduino-uno-rev3-pinout:1:0',
    doc: 'arduino-uno-rev3-pinout',
    page: 1,
    section: '',
    text: 'MAXIMUM current per I/O pin is 20mA',
  },
  {
    id: 'atmega328p:308:9',
    doc: 'atmega328p',
    page: 308,
    section: '29.1 Absolute Maximum Ratings',
    text: 'DC Current per I/O Pin 40.0mA',
  },
];

const loadEngine = vi.fn();
vi.mock('../../app/lib/ask/runtime', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../app/lib/ask/runtime')>()),
  loadEngine: () => loadEngine(),
}));

const { AskPage } = await import('../../app/routes/AskPage');
const { IndexMissingError } = await import('../../app/lib/ask/runtime');

const renderAsk = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/ask" element={<AskPage />} />
      </Routes>
    </MemoryRouter>,
  );

describe('Ask page', () => {
  beforeEach(() => {
    loadEngine.mockReset();
    sessionStorage.clear();
  });

  it('offers example questions before anything is asked', () => {
    renderAsk('/ask');
    expect(screen.getByRole('list', { name: 'Example questions' })).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Your question' })).toBeInTheDocument();
  });

  it('shows the ranked passages when the browser cannot run the answer model', async () => {
    loadEngine.mockResolvedValue({
      index: { titles: new Map([['arduino-uno-rev3-pinout', 'Arduino UNO Rev3 full pinout']]) },
      search: vi.fn().mockResolvedValue({ results: passages }),
    });
    renderAsk('/ask?q=How+much+current+can+a+pin+supply%3F');
    const list = await screen.findByRole('region', { name: 'Most relevant passages' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByText(/can't run the answer model/)).toBeInTheDocument();
    // Arduino's pinout is hosted: opens in the viewer. Microchip's datasheet links out at the page.
    expect(within(list).getByRole('button', { name: /full pinout, page 1/ })).toBeInTheDocument();
    expect(within(list).getByRole('link', { name: /page 308/ })).toHaveAttribute(
      'href',
      expect.stringMatching(/#page=308$/),
    );
  });

  it('says so when the search index has not been built', async () => {
    loadEngine.mockRejectedValue(new IndexMissingError('The search index has not been built yet.'));
    renderAsk('/ask?q=anything');
    expect(await screen.findByText(/has not been built yet/)).toBeInTheDocument();
  });
});
