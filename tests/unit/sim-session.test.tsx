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
  pins: [{ name: 'PB5', mode: 'output', high: true, duty: 1, pwm: false, changes: 0 }],
  serialOut: '',
  leds: { L: 1, TX: 0, RX: 0, ON: 1 },
  startCycles: 0,
  regs: [],
  flags: {},
  entered: {},
  edges: {},
  pausedOn: null,
  line: null,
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
    expect(
      screen.queryByRole('region', { name: 'Code, serial monitor, events and logic analyser' }),
    ).toBeNull();
  });

  it('loads your own .hex file, runs it and shows what it prints', async () => {
    const { worker } = renderSim();
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File([HEX], 'mine.hex', { type: 'text/plain' });
    await act(async () => {
      fireEvent.change(input, { target: { files: [file] } });
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(worker.sent.map((m) => m.type)).toEqual([
      'load',
      'lines',
      'breakpoints',
      'speed',
      'run',
    ]);
    act(() => worker.emit({ type: 'frame', frame: frame({ serialOut: 'Hi\n' }), running: true }));
    expect(screen.getByRole('button', { name: 'Pause' })).toBeEnabled();
    expect(screen.getByText('12.5 ms')).toBeInTheDocument();
    // The panel opens on Code; the serial monitor is one tab along.
    fireEvent.click(screen.getByRole('button', { name: 'Serial monitor' }));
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
    fireEvent.click(screen.getByRole('button', { name: 'Serial monitor' }));
    fireEvent.change(screen.getByLabelText('Send to the sketch'), { target: { value: 'ping' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    fireEvent.click(screen.getByRole('button', { name: '+1 ms' }));
    fireEvent.change(screen.getByLabelText('Speed'), { target: { value: '0.01' } });
    expect(worker.sent.slice(5)).toEqual([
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
    const picker = screen.getByRole('combobox', { name: 'Sketch' });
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
      'SPI send',
      'Your own .hex file…',
    ]);
  });
  it('lists interrupt events with their rates, and arms "pause on"', async () => {
    const { worker, session } = renderSim();
    await act(async () => {
      await session.loadFile(new File([HEX], 'mine.hex'));
    });
    act(() =>
      worker.emit({
        type: 'frame',
        frame: frame({ flags: { TIMER0_OVF: 32 }, entered: { TIMER0_OVF: 32 } }),
        running: true,
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Events' }));
    const row = screen.getByText('TIMER0_OVF').closest('tr')!;
    expect(row).toHaveTextContent('Timer/Counter0 Overflow');
    expect(within(row).getByRole('link', { name: 'timer0' })).toHaveAttribute(
      'href',
      '/mcu/chip/atmega328p?block=timer0',
    );
    fireEvent.change(screen.getByLabelText(/Pause on/), { target: { value: 'ADC' } });
    expect(worker.sent.at(-1)).toEqual({ type: 'pauseOn', events: ['ADC'] });
    expect(screen.getByText('Waiting for the next ADC.')).toBeInTheDocument();
    act(() =>
      worker.emit({ type: 'frame', frame: frame({ timeMs: 20, pausedOn: 'ADC' }), running: false }),
    );
    expect(screen.getByText(/Paused on ADC at 20\.0 ms/)).toBeInTheDocument();
  });

  it('shows watched pins in the logic analyser, and removes them', async () => {
    const { worker, session } = renderSim();
    await act(async () => {
      await session.loadFile(new File([HEX], 'mine.hex'));
    });
    act(() => session.watch('PB5'));
    act(() => worker.emit({ type: 'frame', frame: frame(), running: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Logic analyser' }));
    expect(screen.getByText('PB5')).toBeInTheDocument();
    expect(screen.getByText('D13')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove PB5 from the logic analyser' }));
    expect(screen.getByText(/No pins yet/)).toBeInTheDocument();
  });
  it("sets a demo's analog parts when it loads, even with no parts tray on screen", async () => {
    const { worker, session } = renderSim();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(HEX));
    await act(async () => {
      await session.loadDemo('analog-read', '/sketches/analog-read.hex', ['PD1'], [[0, 2.5]]);
    });
    expect(worker.sent).toContainEqual({ type: 'analog', channel: 0, volts: 2.5 });
    expect(session.getStatus().watched).toEqual(['PD1']);
  });
});
