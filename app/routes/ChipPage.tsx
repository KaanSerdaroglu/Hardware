import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { ChipDiagram } from '../components/chip/ChipDiagram';
import {
  BlockList,
  BlockPanel,
  ChipOverview,
  ChipPinPanel,
  RegisterView,
} from '../components/chip/ChipPanels';
import { FoldSources } from '../components/mcu/foldSources';
import { Segmented } from '../components/Segmented';
import { ChipPinout } from '../components/chip/ChipPinout';
import { RunBar } from '../components/sim/RunBar';
import { TourPanel } from '../components/tour/TourPanel';
import { useTour } from '../components/tour/tourContext';
import { SimStrip } from '../components/sim/SimStrip';
import { useSimPins, useSimStatus, useSimTrace } from '../components/sim/simContext';
import { useLab } from '../lib/lab';
import { keepSim, useSimLink } from '../lib/sim/params';
import {
  arduinoLabels,
  chipPart,
  getChip,
  indexChip,
  loadReadingLevel,
  saveReadingLevel,
  type ReadingLevel,
} from '../lib/chips';
import type { Citation } from '../schemas';
import { NotFoundPage } from './NotFoundPage';

const DatasheetViewer = lazy(() => import('../components/datasheet/DatasheetViewer'));

/**
 * The chip explorer: the chip's blocks as a diagram (or its pinout), each block's registers bit
 * by bit, and its pins traced to the board's headers. State lives in the URL (?block=,
 * ?register=, ?pin=, ?view=pinout) so every view can be linked to, and the browser's back button
 * steps back through it. The reading level is a per-browser preference instead.
 */
export function ChipPage() {
  const { chipId = '' } = useParams();
  const chip = getChip(chipId);
  const index = useMemo(() => (chip ? indexChip(chip) : undefined), [chip]);
  const lab = useLab();
  const board = lab.board;
  const part = useMemo(() => (chip ? chipPart(board, chip.id) : undefined), [board, chip]);
  const [params, setParams] = useSearchParams();
  const [hovered, setHovered] = useState<string | null>(null);
  const [citation, setCitation] = useState<Citation | null>(null);
  const [level, setLevel] = useState<ReadingLevel>(loadReadingLevel);
  const simLink = useSimLink();
  const tour = useTour();
  const levels = useSimPins();
  const trace = useSimTrace();
  const { source } = useSimStatus();
  // Live views only while something is loaded.
  const tracing = source && trace && trace.timeMs > 0 ? trace : null;
  const blockStates = tracing?.blocks;
  const liveOf = (id: string) => {
    const value = tracing?.value(id);
    return value === undefined
      ? undefined
      : { value, changed: tracing!.changedBits.get(id) ?? 0, frame: tracing!.version };
  };
  const arduino = useMemo(
    () => (chip && part ? arduinoLabels(board, part.refdes, chip) : new Map<number, string>()),
    [board, chip, part],
  );

  const register = index?.registerById.get(params.get('register') ?? '');
  const pinNumber = Number(params.get('pin'));
  const pin = index?.pinByNumber.get(pinNumber);
  const block = index?.blockById.get(register?.block ?? params.get('block') ?? '');

  const view = params.get('view') === 'pinout' ? 'pinout' : 'blocks';
  // A new selection replaces the old one but keeps the chosen view.
  const go = useCallback(
    (next: Record<string, string>) =>
      setParams((prev) =>
        keepSim(prev, { ...next, ...(prev.get('view') === 'pinout' ? { view: 'pinout' } : {}) }),
      ),
    [setParams],
  );
  const selectBlock = useCallback((id: string) => go({ block: id }), [go]);
  const selectRegister = useCallback((id: string) => go({ register: id }), [go]);
  const selectPin = useCallback((n: number) => go({ pin: String(n) }), [go]);
  const clear = useCallback(() => go({}), [go]);
  const setView = (v: 'blocks' | 'pinout') =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (v === 'pinout') next.set('view', 'pinout');
      else next.delete('view');
      return next;
    });
  const changeLevel = (l: ReadingLevel) => {
    setLevel(l);
    saveReadingLevel(l);
  };

  // Escape steps out one level: register → its block → nothing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || citation) return;
      if (register) selectBlock(register.block);
      else clear();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [citation, register, selectBlock, clear]);

  if (!chip || !index) return <NotFoundPage />;

  const backTo = simLink(part ? `${lab.base}?part=${encodeURIComponent(part.group.id)}` : lab.base);
  const schematic = part?.card.citations.find((c) => c.doc !== chip.datasheet);
  const wiringSources: Citation[] =
    schematic && part
      ? [
          {
            doc: schematic.doc,
            page: schematic.page,
            section: `${part.group.name}, ${part.refdes}`,
            quote: part.refdes,
          },
        ]
      : [];

  return (
    <FoldSources.Provider value={true}>
      <div className="workbench chip-workbench">
        <h1 className="visually-hidden">Chip explorer: {chip.name}</h1>
        <aside className="workbench-list" aria-label="Blocks">
          <BlockList
            index={index}
            selectedBlock={pin ? null : (block?.id ?? null)}
            blockStates={blockStates}
            onSelect={selectBlock}
            onHover={setHovered}
          />
        </aside>

        <div
          className="viewport chip-viewport"
          role="region"
          aria-label={`Inside the ${chip.name}`}
        >
          <div className="chip-bar">
            <Link className="inline-link" to={backTo}>
              Back to the board
            </Link>
            <p className="chip-bar-name">
              <span className="mono">{chip.name}</span>
              <span className="muted">
                {' '}
                {chip.package}
                {part ? `, ${part.refdes} on the board` : ''}
              </span>
            </p>
            <div className="chip-bar-switches">
              <Segmented
                label="Show"
                options={[
                  { value: 'blocks', label: 'Blocks' },
                  { value: 'pinout', label: 'Pinout' },
                ]}
                value={view}
                onChange={setView}
              />
              <Segmented
                label="Reading level"
                options={[
                  { value: 'basics', label: 'Basics' },
                  { value: 'depth', label: 'In depth' },
                ]}
                value={level}
                onChange={changeLevel}
              />
            </div>
          </div>
          <RunBar />
          <div className="chip-canvas">
            {view === 'pinout' ? (
              <ChipPinout
                index={index}
                arduino={arduino}
                levels={levels}
                selectedBlock={pin ? null : (block?.id ?? null)}
                selectedPin={pin?.number ?? null}
                onSelectPin={selectPin}
              />
            ) : (
              <ChipDiagram
                index={index}
                arduino={arduino}
                levels={levels}
                blockStates={blockStates}
                pulse={tracing?.version}
                lastVector={tracing?.lastVector}
                selectedBlock={pin ? null : (block?.id ?? null)}
                selectedPin={pin?.number ?? null}
                hoveredBlock={hovered}
                onSelectBlock={selectBlock}
                onSelectPin={selectPin}
                onHoverBlock={setHovered}
              />
            )}
          </div>
          <SimStrip onOpenCitation={setCitation} />
        </div>

        <aside className="workbench-card" aria-label="Selected block" aria-live="polite">
          {tour ? (
            <TourPanel onOpenCitation={setCitation} />
          ) : pin ? (
            <ChipPinPanel
              index={index}
              pinNumber={pin.number}
              board={board}
              refdes={part?.refdes}
              boardCitations={wiringSources}
              onSelectBlock={selectBlock}
              onOpenCitation={setCitation}
              onClear={clear}
            />
          ) : register ? (
            <RegisterView
              key={register.id}
              index={index}
              reg={register}
              level={level}
              live={liveOf(register.id)}
              onBack={() => selectBlock(register.block)}
              onOpenCitation={setCitation}
            />
          ) : block ? (
            <BlockPanel
              index={index}
              block={block}
              level={level}
              liveValue={tracing ? (id) => tracing.value(id) : undefined}
              onSelectRegister={selectRegister}
              onSelectPin={selectPin}
              onOpenCitation={setCitation}
              onClear={clear}
            />
          ) : (
            <ChipOverview index={index} />
          )}
        </aside>

        {citation && (
          <Suspense fallback={null}>
            <DatasheetViewer citation={citation} onClose={() => setCitation(null)} />
          </Suspense>
        )}
      </div>
    </FoldSources.Provider>
  );
}
