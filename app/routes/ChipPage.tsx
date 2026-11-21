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
import { unoBoard } from '../lib/board';
import { chipPart, getChip, indexChip } from '../lib/chips';
import type { Citation } from '../schemas';
import { NotFoundPage } from './NotFoundPage';

const DatasheetViewer = lazy(() => import('../components/datasheet/DatasheetViewer'));

/**
 * The chip explorer: the chip's blocks as a diagram, each block's registers bit by bit, and its
 * pins traced to the board's headers. State lives in the URL (?block=, ?register=, ?pin=) so
 * every view can be linked to, and the browser's back button steps back through it.
 */
export function ChipPage() {
  const { chipId = '' } = useParams();
  const chip = getChip(chipId);
  const index = useMemo(() => (chip ? indexChip(chip) : undefined), [chip]);
  const board = unoBoard;
  const part = useMemo(() => (chip ? chipPart(board, chip.id) : undefined), [board, chip]);
  const [params, setParams] = useSearchParams();
  const [hovered, setHovered] = useState<string | null>(null);
  const [citation, setCitation] = useState<Citation | null>(null);

  const register = index?.registerById.get(params.get('register') ?? '');
  const pinNumber = Number(params.get('pin'));
  const pin = index?.pinByNumber.get(pinNumber);
  const block = index?.blockById.get(register?.block ?? params.get('block') ?? '');

  const selectBlock = useCallback((id: string) => setParams({ block: id }), [setParams]);
  const selectRegister = useCallback((id: string) => setParams({ register: id }), [setParams]);
  const selectPin = useCallback((n: number) => setParams({ pin: String(n) }), [setParams]);
  const clear = useCallback(() => setParams({}), [setParams]);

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

  const backTo = part ? `/mcu?part=${encodeURIComponent(part.group.id)}` : '/mcu';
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
    <div className="workbench chip-workbench">
      <h1 className="visually-hidden">Chip explorer: {chip.name}</h1>
      <aside className="workbench-list" aria-label="Blocks">
        <BlockList
          index={index}
          selectedBlock={pin ? null : (block?.id ?? null)}
          onSelect={selectBlock}
          onHover={setHovered}
        />
      </aside>

      <div className="viewport chip-viewport" role="region" aria-label={`Inside the ${chip.name}`}>
        <div className="chip-bar">
          <Link className="inline-link" to={backTo}>
            Back to the board
          </Link>
          <p>
            <span className="mono">{chip.name}</span>
            <span className="muted">
              {' '}
              {chip.package}
              {part ? `, ${part.refdes} on the board` : ''}
            </span>
          </p>
        </div>
        <div className="chip-canvas">
          <ChipDiagram
            index={index}
            selectedBlock={pin ? null : (block?.id ?? null)}
            selectedPin={pin?.number ?? null}
            hoveredBlock={hovered}
            onSelectBlock={selectBlock}
            onSelectPin={selectPin}
            onHoverBlock={setHovered}
          />
        </div>
      </div>

      <aside className="workbench-card" aria-label="Selected block" aria-live="polite">
        {pin ? (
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
            onBack={() => selectBlock(register.block)}
            onOpenCitation={setCitation}
          />
        ) : block ? (
          <BlockPanel
            index={index}
            block={block}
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
  );
}
