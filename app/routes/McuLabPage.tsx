import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { BoardViewport } from '../components/mcu/BoardViewport';
import { PartCardPanel } from '../components/mcu/PartCardPanel';
import { PartList } from '../components/mcu/PartList';
import { PinCardPanel } from '../components/mcu/PinCardPanel';
import { connectionsOf, RAIL_THRESHOLD } from '../lib/board';
import { LABS, useLab } from '../lib/lab';
import { getPartCard } from '../lib/partCards';
import { keepSim, useSimLink } from '../lib/sim/params';
import { RunBar } from '../components/sim/RunBar';
import { SimStrip } from '../components/sim/SimStrip';
import { useSim } from '../components/sim/simContext';
import { useBoardLive } from '../components/sim/useBoardLive';
import { TourPanel } from '../components/tour/TourPanel';
import { useTour } from '../components/tour/tourContext';
import { WelcomeCard } from '../components/tour/WelcomeCard';
import { loadSuggestions, loadWelcomed } from '../lib/tours';
import type { Citation } from '../schemas';

// PDF.js is large, so the viewer loads the first time a source is opened.
const DatasheetViewer = lazy(() => import('../components/datasheet/DatasheetViewer'));

export function McuLabPage() {
  const lab = useLab();
  const board = lab.board;
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const selectedPin = board.pinById.has(params.get('pin') ?? '') ? params.get('pin') : null;
  const selectedId =
    !selectedPin && board.groupById.has(params.get('part') ?? '') ? params.get('part') : null;
  const [hoveredGroup, setHoveredGroup] = useState<string | null>(null);
  const [hoveredPin, setHoveredPin] = useState<string | null>(null);
  const [citation, setCitation] = useState<Citation | null>(null);

  const select = useCallback(
    (groupId: string | null) => {
      setParams((prev) => keepSim(prev, groupId ? { part: groupId } : {}), { replace: false });
    },
    [setParams],
  );

  const selectPin = useCallback(
    (pinId: string) => setParams((prev) => keepSim(prev, { pin: pinId })),
    [setParams],
  );
  const sim = useSim();
  const live = useBoardLive();
  const simLink = useSimLink();
  const tour = useTour();
  const [welcome, setWelcome] = useState(() => loadSuggestions() && !loadWelcomed());

  const chipOfGroup = useCallback(
    (groupId: string | null | undefined) =>
      groupId ? getPartCard(board.parts.board, groupId)?.chip : undefined,
    [board],
  );

  // Clicking a chip selects it; clicking it again while selected opens the chip explorer.
  const selectRefdes = useCallback(
    (refdes: string) => {
      const group = board.groupByRefdes.get(refdes);
      if (!group) return;
      const chip = group.id === selectedId ? chipOfGroup(group.id) : undefined;
      // Pressing the board's reset button resets the simulated chip, like the real one.
      if (refdes === 'RESET') sim.reset();
      if (chip) void navigate(simLink(`${lab.base}/chip/${chip}`));
      else select(group.id);
    },
    [board, lab, select, selectedId, chipOfGroup, navigate, sim, simLink],
  );

  const partHint = useCallback(
    (refdes: string) => {
      const group = board.groupByRefdes.get(refdes);
      return group && group.id === selectedId && chipOfGroup(group.id)
        ? 'click again to look inside'
        : undefined;
    },
    [board, selectedId, chipOfGroup],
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
        <nav className="board-switch" aria-label="Board">
          {LABS.map((l) => (
            <Link key={l.id} to={l.base} aria-current={l.id === lab.id ? 'page' : undefined}>
              {l.name}
            </Link>
          ))}
        </nav>
        <PartList
          board={board}
          selectedId={selectedId}
          onSelect={select}
          onHover={setHoveredGroup}
        />
      </aside>
      <div className="lab-stage">
        <RunBar />
        <BoardViewport
          board={board}
          selectedRefdes={selectedRefdes}
          hoveredRefdes={hoveredRefdes}
          selectedPin={selectedPin}
          hoveredPin={hoveredPin}
          markedPads={markedPads}
          onHoverRefdes={hoverRefdes}
          onSelectRefdes={selectRefdes}
          partHint={partHint}
          onHoverPin={setHoveredPin}
          onSelectPin={selectPin}
          live={live}
        />
        <SimStrip onOpenCitation={setCitation} />
      </div>
      <aside className="workbench-card" aria-label="Selected part" aria-live="polite">
        {tour ? (
          <TourPanel onOpenCitation={setCitation} />
        ) : welcome && !selectedPin && !selectedId ? (
          <WelcomeCard onExplore={() => setWelcome(false)} />
        ) : selectedPin ? (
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
