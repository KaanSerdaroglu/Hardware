import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { describe, expect, it } from 'vitest';
import { ChipPage } from '../../app/routes/ChipPage';

function LocationProbe() {
  const loc = useLocation();
  return <output data-testid="location">{loc.pathname + loc.search}</output>;
}

const renderChip = (path = '/mcu/chip/atmega328p') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route
          path="/mcu/chip/:chipId"
          element={
            <>
              <ChipPage />
              <LocationProbe />
            </>
          }
        />
        <Route path="*" element={<LocationProbe />} />
      </Routes>
    </MemoryRouter>,
  );

const card = () => screen.getByRole('complementary', { name: 'Selected block' });

describe('Chip explorer', () => {
  it('draws every block and lists them', () => {
    const { container } = renderChip();
    expect(container.querySelectorAll('.chip-block')).toHaveLength(17);
    const list = screen.getByRole('navigation', { name: 'Blocks of the ATmega328P' });
    expect(within(list).getAllByRole('button')).toHaveLength(17);
    expect(screen.getByRole('heading', { name: 'Inside the ATmega328P' })).toBeInTheDocument();
  });

  it('opens a block from the diagram, with its registers, pins, sources and Ask link', () => {
    const { container } = renderChip();
    fireEvent.click(container.querySelector('[data-block="timer0"]')!);
    expect(screen.getByTestId('location')).toHaveTextContent('/mcu/chip/atmega328p?block=timer0');
    expect(within(card()).getByRole('heading', { level: 2, name: 'Timer/Counter0' })).toBeVisible();
    expect(within(card()).getByRole('button', { name: /TCCR0A/ })).toBeInTheDocument();
    expect(within(card()).getByRole('button', { name: 'PD6, pin 12' })).toBeInTheDocument();
    expect(within(card()).getByRole('region', { name: 'Sources' })).toBeInTheDocument();
    expect(within(card()).getByRole('link', { name: 'Ask about this block' })).toHaveAttribute(
      'href',
      `/ask?q=${encodeURIComponent('What does the Timer/Counter0 in the ATmega328P do?')}`,
    );
    // The block and its pins are marked on the diagram.
    expect(container.querySelector('[data-block="timer0"]')).toHaveClass('selected');
    expect(container.querySelector('[data-pin="12"]')).toHaveClass('lit');
  });

  it('shows a register bit by bit and steps back with Escape', () => {
    renderChip('/mcu/chip/atmega328p?block=timer0');
    fireEvent.click(within(card()).getByRole('button', { name: /TCCR0B/ }));
    expect(screen.getByTestId('location')).toHaveTextContent('?register=tccr0b');
    expect(within(card()).getByRole('heading', { level: 2, name: 'TCCR0B' })).toBeVisible();
    expect(within(card()).getByText('0x45')).toBeInTheDocument();
    expect(within(card()).getByText('0x25')).toBeInTheDocument();
    // Every bit is explained, reserved ones included.
    const bits = within(card())
      .getAllByRole('listitem')
      .filter((li) => li.closest('.bit-list'));
    expect(bits.map((li) => li.querySelector('.bit-name')?.textContent)).toEqual([
      'FOC0A',
      'FOC0B',
      'Reserved',
      'WGM02',
      'CS02',
      'CS01',
      'CS00',
    ]);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByTestId('location')).toHaveTextContent('?block=timer0');
  });

  it('traces a chip pin to the board headers', () => {
    renderChip('/mcu/chip/atmega328p?pin=19');
    expect(within(card()).getByRole('heading', { level: 2, name: 'PB5' })).toBeVisible();
    const d13 = within(card()).getByRole('link', { name: /D13 on IOH/ });
    expect(d13).toHaveAttribute('href', '/mcu?pin=IOH.6');
    expect(within(card()).getByRole('link', { name: /SCK on ICSP/ })).toBeInTheDocument();
    expect(within(card()).getByRole('button', { name: 'SPI' })).toBeInTheDocument();
    expect(within(card()).getByRole('button', { name: 'Port B' })).toBeInTheDocument();
  });

  it('links back to the chip on the board', () => {
    renderChip();
    fireEvent.click(screen.getByRole('link', { name: 'Back to the board' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/mcu?part=atmega328p');
  });

  it('shows the not-found page for an unknown chip', () => {
    renderChip('/mcu/chip/nope');
    expect(screen.queryByRole('navigation', { name: /Blocks of/ })).not.toBeInTheDocument();
  });
});
