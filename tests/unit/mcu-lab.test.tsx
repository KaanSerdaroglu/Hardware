import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { SimProvider } from '../../app/components/sim/SimProvider';
import { fakeSession } from './fake-sim';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { McuLabPage } from '../../app/routes/McuLabPage';

// WebGL is not available in jsdom; the 3D scene is covered by the browser tests. The stand-in
// offers one "click" on the ATmega328P (ZU4), to test what a click on the board does.
vi.mock('../../app/components/board/three/BoardScene', () => ({
  BoardScene: ({ onSelect }: { onSelect: (refdes: string) => void }) => (
    <button type="button" onClick={() => onSelect('ZU4')}>
      Click ZU4 in 3D
    </button>
  ),
}));

function LocationProbe() {
  const loc = useLocation();
  return <output data-testid="location">{loc.pathname + loc.search}</output>;
}

const renderLab = (path = '/mcu') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <SimProvider session={fakeSession().session}>
        <Routes>
          <Route path="/mcu/chip/:chipId" element={<LocationProbe />} />
          <Route
            path="/mcu"
            element={
              <>
                <McuLabPage />
                <LocationProbe />
              </>
            }
          />
        </Routes>
      </SimProvider>
    </MemoryRouter>,
  );

describe('Microcontroller lab', () => {
  // These tests are about a returning visitor; the welcome card has its own test below.
  beforeEach(() => localStorage.setItem('hardware-explorer:welcomed', 'yes'));

  const panel = () => screen.queryByRole('complementary', { name: 'Selected part' });
  const openParts = () => fireEvent.click(screen.getByRole('button', { name: 'Parts' }));

  it('opens on the board alone, with the parts list behind the rail', () => {
    renderLab();
    expect(screen.queryByRole('complementary', { name: 'Parts on the board' })).toBeNull();
    expect(screen.queryByRole('complementary', { name: 'Tours' })).toBeNull();
    expect(panel()).toBeNull();
    openParts();
    const list = screen.getByRole('complementary', { name: 'Parts on the board' });
    expect(within(list).getByRole('heading', { name: 'Chips' })).toBeInTheDocument();
    // 36 parts and the drawer's close button.
    expect(within(list).getAllByRole('button')).toHaveLength(37);
  });

  it('selects a part from the list and puts it in the URL', () => {
    renderLab();
    openParts();
    fireEvent.click(screen.getByRole('button', { name: /ATmega16U2 USB interface chip/ }));
    expect(
      screen.getByRole('heading', { level: 2, name: 'ATmega16U2 USB interface chip' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/mcu?part=atmega16u2');
    expect(screen.getByRole('button', { name: /ATmega16U2 USB interface chip/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('closes one layer at a time with Escape: the drawer, then the selection', () => {
    renderLab('/mcu?part=resonator');
    expect(
      screen.getByRole('heading', { level: 2, name: '16 MHz ceramic resonator' }),
    ).toBeInTheDocument();
    expect(screen.getByText('CSTCE16M0V53-R0')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'p' });
    expect(screen.getByRole('complementary', { name: 'Parts on the board' })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('complementary', { name: 'Parts on the board' })).toBeNull();
    expect(panel()).not.toBeNull();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(panel()).toBeNull();
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/mcu$/);
  });

  it('closes the panel with its close button', () => {
    renderLab('/mcu?part=resonator');
    fireEvent.click(screen.getByRole('button', { name: 'Close the panel' }));
    expect(panel()).toBeNull();
  });

  it('ignores unknown parts in the URL', () => {
    renderLab('/mcu?part=flux-capacitor');
    expect(panel()).toBeNull();
  });

  it('opens the tour list from the Tours button or T, but not while typing', () => {
    renderLab();
    fireEvent.click(screen.getByRole('button', { name: 'Tours' }));
    const tours = screen.getByRole('complementary', { name: 'Tours' });
    expect(within(tours).getByRole('link', { name: 'Blink' })).toHaveAttribute(
      'href',
      '/mcu?tour=blink&step=1',
    );
    expect(within(tours).getByRole('link', { name: 'All tours and lessons' })).toHaveAttribute(
      'href',
      '/tours',
    );
    fireEvent.keyDown(window, { key: 't' });
    expect(screen.queryByRole('complementary', { name: 'Tours' })).toBeNull();
    fireEvent.keyDown(window, { key: 't' });
    expect(screen.getByRole('complementary', { name: 'Tours' })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('complementary', { name: 'Tours' })).toBeNull();
    // Typing a T into a text box is just typing.
    const box = document.createElement('input');
    document.body.append(box);
    fireEvent.keyDown(box, { key: 't' });
    expect(screen.queryByRole('complementary', { name: 'Tours' })).toBeNull();
    box.remove();
  });

  it('opens a header pin from the header card and shows where it is wired', () => {
    renderLab('/mcu?part=header-digital-high');
    fireEvent.click(screen.getByRole('button', { name: 'D13, pin 6' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/mcu?pin=IOH.6');
    expect(screen.getByRole('heading', { level: 2, name: 'D13' })).toBeInTheDocument();
    expect(screen.getByText('Signal name').nextElementSibling).toHaveTextContent('SCK');
    const wired = screen.getByText('Wired to').nextElementSibling as HTMLElement;
    expect(wired).toHaveTextContent('ATmega328P microcontroller, pin 19 (PB5)');
  });

  it('summarises supply pins instead of listing every pad', () => {
    renderLab('/mcu?pin=POWER.6');
    expect(screen.getByRole('heading', { level: 2, name: 'GND' })).toBeInTheDocument();
    expect(screen.getByText(/other pads across the board/)).toBeInTheDocument();
  });

  it('links pins that share a wire', () => {
    renderLab('/mcu?pin=AD.5');
    fireEvent.click(screen.getByRole('button', { name: /SDA on IOH/ }));
    expect(screen.getByTestId('location')).toHaveTextContent('/mcu?pin=IOH.9');
  });

  it('shows a written part card with its sources', () => {
    renderLab('/mcu?part=atmega328p');
    expect(screen.queryByText(/hasn't been written yet/)).not.toBeInTheDocument();
    expect(screen.getByText(/keeps the program in 32 KB of flash/)).toBeInTheDocument();
    const sources = screen.getByRole('region', { name: 'Sources' });
    expect(within(sources).getAllByRole('listitem')).toHaveLength(7);
    // The Microchip datasheet is link-only: it opens the official PDF at the cited page.
    const link = within(sources).getAllByRole('link', { name: /ATmega48A.*page 303/ })[0]!;
    expect(link).toHaveAttribute('href', expect.stringMatching(/DS40002061B\.pdf#page=303$/));
    expect(link).toHaveAttribute('target', '_blank');
    // Arduino's schematic is hosted with the app, so it opens in the viewer instead.
    expect(
      within(sources).getAllByRole('button', { name: /Arduino UNO Rev3 schematic, page 1/ }),
    ).not.toHaveLength(0);
  });

  it('shows a pin card shared by several pins', () => {
    renderLab('/mcu?pin=ICSP.3');
    expect(screen.getByRole('heading', { level: 2, name: 'SCK' })).toBeInTheDocument();
    expect(screen.getByText(/D13 is the ATmega328P's pin PB5/)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Source 1: Arduino UNO Rev3 full pinout, page 1/ }),
    ).toBeInTheDocument();
  });

  it('opens the chip explorer from the chip: a button on its card, or a second click on it', async () => {
    renderLab();
    const click3d = await screen.findByRole('button', { name: 'Click ZU4 in 3D' });
    fireEvent.click(click3d);
    expect(screen.getByTestId('location')).toHaveTextContent('/mcu?part=atmega328p');
    expect(screen.getByRole('link', { name: 'Look inside the chip' })).toHaveAttribute(
      'href',
      '/mcu/chip/atmega328p',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Click ZU4 in 3D' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/mcu/chip/atmega328p');
  });

  it('links a header pin to the same pin inside the chip', () => {
    renderLab('/mcu?pin=IOH.6');
    expect(screen.getByRole('link', { name: 'inside the chip' })).toHaveAttribute(
      'href',
      '/mcu/chip/atmega328p?pin=19',
    );
  });

  it('does not offer a chip explorer for parts without one', () => {
    renderLab('/mcu?part=atmega16u2');
    expect(screen.queryByRole('link', { name: 'Look inside the chip' })).not.toBeInTheDocument();
  });
  it('opens a first visit on the tour list, and later visits on the board alone', () => {
    localStorage.clear();
    const first = renderLab();
    expect(screen.getByRole('heading', { name: 'Tours of the Uno' })).toBeInTheDocument();
    // Opened by itself, the list leaves focus where it was.
    expect(screen.getByRole('heading', { name: 'Tours of the Uno' })).not.toHaveFocus();
    expect(localStorage.getItem('hardware-explorer:welcomed')).toBe('yes');
    first.unmount();
    renderLab();
    expect(screen.queryByRole('complementary', { name: 'Tours' })).toBeNull();
  });

  it('does not open the tour list by itself when suggestions are off', () => {
    localStorage.clear();
    localStorage.setItem('hardware-explorer:tour-suggestions', 'off');
    renderLab();
    expect(screen.queryByRole('complementary', { name: 'Tours' })).toBeNull();
  });
});
