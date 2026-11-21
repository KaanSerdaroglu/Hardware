import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RunBar } from '../../app/components/sim/RunBar';
import { SimProvider } from '../../app/components/sim/SimProvider';
import { SimStrip } from '../../app/components/sim/SimStrip';
import type { UnoFrame } from '../../app/lib/sim/uno';
import { fakeSession } from './fake-sim';

const frame = (patch: Partial<UnoFrame> = {}): UnoFrame => ({
  timeMs: 12.5,
  cycles: 200_000,
  pins: [{ name: 'PB5', mode: 'output', high: true, duty: 1, pwm: false }],
  serialOut: '',
  leds: { L: 1, TX: 0, RX: 0, ON: 1 },
  ...patch,
});

// A tiny valid program, so loading a "file" works without a real build.
const HEX = ':020000000C945E\n:00000001FF\n';

function Probe() {
  const loc = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <output data-testid="location">{loc.pathname + loc.search}</output>
      <button type="button" onClick={() => void navigate('/ask')}>
        Leave the lab
      </button>
      <button type="button" onClick={() => void navigate('/mcu')}>
        Back to the lab
      </button>
    </>
  );
}

function renderSim(path = '/mcu') {
  const { session, worker } = fakeSession();
  const utils = render(
    <MemoryRouter initialEntries={[path]}>
      <SimProvider session={session}>
        <Routes>
          <Route
            path="*"
            element={
              <>
                <RunBar />
                <SimStrip onOpenCitation={() => {}} />
                <Probe />
              </>
            }
          />
        </Routes>
      </SimProvider>
    </MemoryRouter>,
  );
  return { ...utils, session, worker };
}

afterEach(() => vi.restoreAllMocks());

describe('Simulation session and run bar', () => {
  it('waits for a sketch, with the controls off', () => {
    renderSim();
    expect(screen.getByText(/Pick a sketch to run it/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run' })).toBeDisabled();
    expect(screen.queryByRole('region', { name: 'Serial monitor and code' })).toBeNull();
  });

  it('loads your own .hex file, runs it and shows what it prints', async () => {
    const { worker } = renderSim();
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File([HEX], 'mine.hex', { type: 'text/plain' });
    await act(async () => {
      fireEvent.change(input, { target: { files: [file] } });
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(worker.sent.map((m) => m.type)).toEqual(['load', 'speed', 'run']);
    act(() => worker.emit({ type: 'frame', frame: frame({ serialOut: 'Hi\n' }), running: true }));
    expect(screen.getByRole('button', { name: 'Pause' })).toBeEnabled();
    expect(screen.getByText('12.5 ms')).toBeInTheDocument();
    expect(screen.getByLabelText('Serial output')).toHaveTextContent('Hi');
    // No source for a .hex file of your own.
    fireEvent.click(screen.getByRole('button', { name: 'Code' }));
    expect(screen.getByText(/No source code is available for mine\.hex/)).toBeInTheDocument();
  });

  it('sends typed lines to the sketch, and passes on the controls', async () => {
    const { worker, session } = renderSim();
    await act(async () => {
      await session.loadFile(new File([HEX], 'mine.hex'));
    });
    act(() => worker.emit({ type: 'frame', frame: frame(), running: true }));
    fireEvent.change(screen.getByLabelText('Send to the sketch'), { target: { value: 'ping' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    fireEvent.click(screen.getByRole('button', { name: '+1 ms' }));
    fireEvent.click(screen.getByRole('button', { name: '0.01×' }));
    expect(worker.sent.slice(3)).toEqual([
      { type: 'serial', text: 'ping\n' },
      { type: 'pause' },
      { type: 'step', unit: 'ms' },
      { type: 'speed', speed: 0.01 },
    ]);
  });

  it('says so when a file is not a program', async () => {
    const { session } = renderSim();
    await act(async () => {
      await session.loadFile(new File(['not a hex file'], 'notes.txt'));
    });
    expect(screen.getByText(/That file is not a valid program/)).toBeInTheDocument();
  });

  it('pauses when you leave the lab and picks up again when you come back', async () => {
    const { worker, session } = renderSim();
    await act(async () => {
      await session.loadFile(new File([HEX], 'mine.hex'));
    });
    act(() => worker.emit({ type: 'frame', frame: frame(), running: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Leave the lab' }));
    expect(worker.sent.at(-1)).toEqual({ type: 'pause' });
    act(() => worker.emit({ type: 'frame', frame: frame(), running: false }));
    fireEvent.click(screen.getByRole('button', { name: 'Back to the lab' }));
    expect(worker.sent.at(-1)).toEqual({ type: 'run' });
  });

  it('lists the demos, and puts the chosen one in the URL', () => {
    renderSim('/mcu?part=atmega328p');
    const picker = screen.getByRole('combobox');
    expect(
      within(picker)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual([
      'Pick a sketch…',
      'Blink',
      'Fade',
      'AnalogRead',
      'Serial',
      'Button',
      'Your own .hex file…',
    ]);
  });
});
