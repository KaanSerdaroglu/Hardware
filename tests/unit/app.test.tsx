import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { App } from '../../app/App';

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );

describe('App shell', () => {
  it('shows both labs on the home page', () => {
    renderAt('/');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/inside/i);
    expect(screen.getByRole('navigation', { name: 'Labs' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /microcontroller lab/i }).length).toBeGreaterThan(0);
  });

  it('routes to the microcontroller lab', () => {
    renderAt('/mcu');
    expect(
      screen.getByRole('heading', { level: 1, name: 'Microcontroller lab' }),
    ).toBeInTheDocument();
  });

  it('shows a not-found page for unknown routes', () => {
    renderAt('/nowhere');
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  });
});
