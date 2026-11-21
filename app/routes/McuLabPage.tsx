import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { BoardViewport } from '../components/mcu/BoardViewport';
import { PartCardPanel } from '../components/mcu/PartCardPanel';
import { PartList } from '../components/mcu/PartList';
import { PinCardPanel } from '../components/mcu/PinCardPanel';
import { connectionsOf, RAIL_THRESHOLD, unoBoard } from '../lib/board';
import type { Citation } from '../schemas';

// PDF.js is large, so the viewer loads the first time a source is opened.
const DatasheetViewer = lazy(() => import('../components/datasheet/DatasheetViewer'));

export function McuLabPage() {
  const board = unoBoard;
  const [params, setParams] = useSearchParams();
  const selectedPin = board.pinById.has(params.get('pin') ?? '') ? params.get('pin') : null;
  const selectedId =
    !selectedPin && board.groupById.has(params.get('part') ?? '') ? params.get('part') : null;
  const [hoveredGroup, setHoveredGroup] = useState<string | null>(null);
  const [hoveredPin, setHoveredPin] = useState<string | null>(null);
  const [citation, setCitation] = useState<Citation | null>(null);

  const select = useCallback(
    (groupId: string | null) => {
      setParams(groupId ? { part: groupId } : {}, { replace: false });
    },
    [setParams],
  );

  const selectPin = useCallback((pinId: string) => setParams({ pin: pinId }), [setParams]);

  const selectRefdes = useCallback(
    (refdes: string) => {
      const group = board.groupByRefdes.get(refdes);
      if (group) select(group.id);
    },
    [board, select],
  );

  const hoverRefdes = useCallback(
    (refdes: string | null) =>
      setHoveredGroup(refdes ? (board.groupByRefdes.get(refdes)?.id ?? null) : null),
    [board],
  );

  // Pads wired to the selected pin, marked in gold on the board. Supply rails (5V, GND)
  // reach dozens of pads, so those are not marked.
  const markedPads = useMemo(() => {
    const pin = selectedPin ? board.pinById.get(selectedPin) : undefined;
    if (!pin) return [];
    const conns = connectionsOf(board, pin);
    return conns.length > RAIL_THRESHOLD ? [] : conns.map((c) => `${c.refdes}.${c.pad}`);
  }, [board, selectedPin]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // While a source is open, Escape closes the viewer (a modal dialog) instead.
      if (e.key === 'Escape' && !citation) select(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [select, citation]);

  const selectedRefdes = useMemo(
    () => (selectedId ? (board.groupById.get(selectedId)?.refdes ?? []) : []),
    [board, selectedId],
  );
  const hoveredRefdes = useMemo(
    () => (hoveredGroup ? (board.groupById.get(hoveredGroup)?.refdes ?? []) : []),
    [board, hoveredGroup],
  );

  return (
    <div className="workbench">
      <h1 className="visually-hidden">Microcontroller lab: {board.parts.name}</h1>
      <aside className="workbench-list" aria-label="Parts on the board">
        <PartList
          board={board}
          selectedId={selectedId}
          onSelect={select}
          onHover={setHoveredGroup}
        />
      </aside>
      <BoardViewport
        board={board}
        selectedRefdes={selectedRefdes}
        hoveredRefdes={hoveredRefdes}
        selectedPin={selectedPin}
        hoveredPin={hoveredPin}
        markedPads={markedPads}
        onHoverRefdes={hoverRefdes}
        onSelectRefdes={selectRefdes}
        onHoverPin={setHoveredPin}
        onSelectPin={selectPin}
      />
      <aside className="workbench-card" aria-label="Selected part" aria-live="polite">
        {selectedPin ? (
          <PinCardPanel
            board={board}
            pinId={selectedPin}
            onSelectPart={select}
            onSelectPin={selectPin}
            onOpenCitation={setCitation}
            onClear={() => select(null)}
          />
        ) : (
          <PartCardPanel
            board={board}
            selectedId={selectedId}
            onSelectPin={selectPin}
            onOpenCitation={setCitation}
            onClear={() => select(null)}
          />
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
