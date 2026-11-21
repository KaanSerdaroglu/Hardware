import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../../app/App';

// WebGL is not available in jsdom; the 3D scene is covered by the browser tests.
vi.mock('../../app/components/board/three/BoardScene', () => ({ BoardScene: () => null }));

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

  it('routes to the microcontroller lab', async () => {
    renderAt('/mcu');
    expect(
      await screen.findByRole('heading', { level: 1, name: /Microcontroller lab/ }),
    ).toBeInTheDocument();
  });

  it('shows a not-found page for unknown routes', () => {
    renderAt('/nowhere');
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  });
});
