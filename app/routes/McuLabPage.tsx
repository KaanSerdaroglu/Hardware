import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { BoardViewport } from '../components/mcu/BoardViewport';
import { FoldSources } from '../components/mcu/foldSources';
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
import { TourShelf } from '../components/tour/TourShelf';
import { isShortcut } from '../lib/shortcuts';
import { loadSuggestions, loadWelcomed, saveWelcomed } from '../lib/tours';
import type { Citation } from '../schemas';

// PDF.js is large, so the viewer loads the first time a source is opened.
const DatasheetViewer = lazy(() => import('../components/datasheet/DatasheetViewer'));

/** Wide enough for the right panel to sit beside the board; below this, panels cover it. */
const isWide = () =>
  typeof window.matchMedia !== 'function' || window.matchMedia('(min-width: 1101px)').matches;

/**
 * The board fills the page. The Parts button at its top left opens the parts list over it (P);
 * the right panel opens only for a selected part or pin, a running tour, or the tour list (T);
 * the Code button at its bottom right opens the code panel under it (`). Escape closes one layer
 * at a time.
 */
export function McuLabPage() {
  // A fresh page per board: switching boards never carries a panel or tour state across.
  const lab = useLab();
  return <McuLab key={lab.id} />;
}

function McuLab() {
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
  const [partsOpen, setPartsOpen] = useState(false);
  // A first visit on a wide screen opens on the tour list; later visits on the board alone.
  const [toursOpen, setToursOpen] = useState(
    () => loadSuggestions() && !loadWelcomed() && isWide(),
  );
  const [shelfFocus, setShelfFocus] = useState(false);
  // During a tour, what the learner opened beside it: a part or pin they picked, or the tour
  // list. The tour stays on, and a bar at the top of the panel leads back to it.
  // It belongs to one tour step: a new step (or the end of the tour) brings the tour back.
  const [asideOf, setAsideOf] = useState<{ step: string; kind: 'part' | 'tours' } | null>(null);
  const partsButton = useRef<HTMLButtonElement>(null);
  const drawer = useRef<HTMLElement>(null);
  useEffect(() => saveWelcomed(), []);

  const tour = useTour();
  const touring = !!tour;
  const stepKey = tour ? `${tour.tour.id}:${tour.stepNumber}` : null;
  const aside = asideOf && asideOf.step === stepKey ? asideOf.kind : null;
  const setAside = useCallback(
    (kind: 'part' | 'tours' | null) => setAsideOf(kind && stepKey ? { step: stepKey, kind } : null),
    [stepKey],
  );
  const select = useCallback(
    (groupId: string | null) => {
      if (groupId) {
        setToursOpen(false);
        if (touring) setAside('part');
      }
      setParams((prev) => keepSim(prev, groupId ? { part: groupId } : {}), { replace: false });
    },
    [setParams, touring, setAside],
  );

  const selectPin = useCallback(
    (pinId: string) => {
      setToursOpen(false);
      if (touring) setAside('part');
      setParams((prev) => keepSim(prev, { pin: pinId }));
    },
    [setParams, touring, setAside],
  );
  const sim = useSim();
  const live = useBoardLive();
  const simLink = useSimLink();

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

  // What the right panel shows. A tour always shows something: its step, or what the learner
  // opened beside it. Outside tours: the picked pin or part, else the tour list, else nothing.
  const picked = selectedPin ? `pin:${selectedPin}` : selectedId ? `part:${selectedId}` : null;
  const content = tour
    ? aside === 'tours'
      ? 'tours'
      : aside === 'part' && picked
        ? picked
        : 'tour'
    : (picked ?? (toursOpen ? 'tours' : null));
  const panelOpen = content !== null;
  const besideTour = !!tour && content !== 'tour';

  /** The Tours button and T: the tour list, or back from it. */
  const toggleTours = useCallback(() => {
    if (tour) {
      setAside(aside === 'tours' ? null : 'tours');
      setShelfFocus(true);
      return;
    }
    if (content === 'tours') {
      setToursOpen(false);
      return;
    }
    setShelfFocus(true);
    if (selectedPin || selectedId) select(null);
    setToursOpen(true);
  }, [tour, aside, setAside, content, selectedPin, selectedId, select]);

  /** The panel's ×: ends a tour, steps back to a tour, or closes what is shown. */
  const closePanel = useCallback(() => {
    if (tour) {
      if (besideTour) setAside(null);
      else tour.exit();
    } else if (selectedPin || selectedId) select(null);
    else setToursOpen(false);
  }, [tour, besideTour, setAside, selectedPin, selectedId, select]);

  const openParts = useCallback((open: boolean) => {
    setPartsOpen(open);
    if (!open) partsButton.current?.focus();
  }, []);
  useEffect(() => {
    if (partsOpen) drawer.current?.focus();
  }, [partsOpen]);

  // When a tour ends, the panel goes back to the tour list.
  const lastTour = useRef(tour?.tour.id);
  useEffect(() => {
    const id = tour?.tour.id;
    if (lastTour.current && !id) {
      setShelfFocus(true);
      setToursOpen(true);
      select(null);
    }
    lastTour.current = id;
  }, [tour, select]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // While a source is open, Escape closes the viewer (a modal dialog) instead.
      if (citation) return;
      if (e.key === 'Escape') {
        // One layer at a time; Escape never ends a tour (its × and Exit the tour do).
        if (partsOpen) openParts(false);
        else if (besideTour) setAside(null);
        else if (selectedPin || selectedId) select(null);
        else if (panelOpen && !tour) closePanel();
        return;
      }
      if (!isShortcut(e)) return;
      if (e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        openParts(!partsOpen);
      } else if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        toggleTours();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    select,
    citation,
    partsOpen,
    openParts,
    selectedPin,
    selectedId,
    panelOpen,
    closePanel,
    besideTour,
    setAside,
    tour,
    toggleTours,
  ]);

  const selectedRefdes = useMemo(
    () => (selectedId ? (board.groupById.get(selectedId)?.refdes ?? []) : []),
    [board, selectedId],
  );
  const hoveredRefdes = useMemo(
    () => (hoveredGroup ? (board.groupById.get(hoveredGroup)?.refdes ?? []) : []),
    [board, hoveredGroup],
  );

  // On narrow screens the drawer covers the board, so picking a part closes it.
  const pickFromList = (groupId: string | null) => {
    select(groupId);
    if (groupId && !isWide()) setPartsOpen(false);
  };

  return (
    <FoldSources.Provider value={true}>
      <div className={`lab${panelOpen ? ' panel-open' : ''}${partsOpen ? ' parts-open' : ''}`}>
        <h1 className="visually-hidden">Microcontroller lab: {board.parts.name}</h1>
        <div className="lab-stage">
          <RunBar
            lead={
              <nav className="board-switch" aria-label="Board">
                {LABS.map((l) => (
                  <Link
                    key={l.id}
                    to={l.base}
                    aria-current={l.id === lab.id ? 'page' : undefined}
                    aria-label={l.name}
                    onClick={(e) => {
                      // Another board ends the tour: ask first.
                      if (
                        tour &&
                        l.id !== lab.id &&
                        !window.confirm(
                          `Switching to the ${l.name} ends the ${tour.tour.title} tour. Switch anyway?`,
                        )
                      )
                        e.preventDefault();
                    }}
                  >
                    {l.id === 'pico' ? 'Pico' : 'Uno'}
                  </Link>
                ))}
              </nav>
            }
            tail={
              <button
                type="button"
                className="run-tours"
                aria-pressed={content === 'tours'}
                title="Tours (T)"
                onClick={toggleTours}
              >
                Tours
              </button>
            }
          />
          <div className="lab-board">
            <button
              ref={partsButton}
              type="button"
              className="board-reveal parts-reveal"
              aria-expanded={partsOpen}
              aria-controls="lab-parts"
              title="Parts on the board (P)"
              onClick={() => openParts(!partsOpen)}
            >
              <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
                <path d="M4 5h12M4 10h12M4 15h12" />
              </svg>
              Parts
            </button>
            {partsOpen && (
              <aside
                id="lab-parts"
                ref={drawer}
                className="lab-drawer"
                aria-label="Parts on the board"
                tabIndex={-1}
              >
                <button
                  type="button"
                  className="panel-close"
                  aria-label="Close the parts list"
                  title="Close (Esc)"
                  onClick={() => openParts(false)}
                >
                  ×
                </button>
                <PartList
                  board={board}
                  selectedId={selectedId}
                  onSelect={pickFromList}
                  onHover={setHoveredGroup}
                />
              </aside>
            )}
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
          </div>
          <SimStrip onOpenCitation={setCitation} />
        </div>
        {panelOpen && (
          <aside
            className="lab-panel"
            aria-label={
              content === 'tour' ? 'Tour' : content === 'tours' ? 'Tours' : 'Selected part'
            }
            aria-live="polite"
          >
            <button
              type="button"
              className="panel-close"
              aria-label={
                content === 'tour'
                  ? 'Close and exit the tour'
                  : besideTour
                    ? 'Back to the tour'
                    : 'Close the panel'
              }
              title={
                content === 'tour'
                  ? 'Close and exit the tour'
                  : besideTour
                    ? 'Back to the tour (Esc)'
                    : 'Close (Esc)'
              }
              onClick={closePanel}
            >
              ×
            </button>
            {tour && besideTour && (
              <div className="tour-bar" role="status">
                <p>
                  The {tour.tour.title} tour is on, at step {tour.stepNumber} of{' '}
                  {tour.tour.steps.length}.
                </p>
                <p className="tour-bar-actions">
                  <button type="button" className="inline-link" onClick={() => setAside(null)}>
                    Back to the tour
                  </button>
                  <button type="button" className="inline-link" onClick={tour.exit}>
                    Exit the tour
                  </button>
                </p>
              </div>
            )}
            {content === 'tour' ? (
              <TourPanel onOpenCitation={setCitation} />
            ) : content === 'tours' ? (
              <TourShelf focusOnOpen={shelfFocus} />
            ) : selectedPin ? (
              <PinCardPanel
                board={board}
                pinId={selectedPin}
                onSelectPart={select}
                onSelectPin={selectPin}
                onOpenCitation={setCitation}
                onClear={() => select(null)}
              />
            ) : selectedId ? (
              <PartCardPanel
                board={board}
                selectedId={selectedId}
                onSelectPin={selectPin}
                onOpenCitation={setCitation}
                onClear={() => select(null)}
              />
            ) : null}
          </aside>
        )}
        {citation && (
          <Suspense fallback={null}>
            <DatasheetViewer citation={citation} onClose={() => setCitation(null)} />
          </Suspense>
        )}
      </div>
    </FoldSources.Provider>
  );
}
