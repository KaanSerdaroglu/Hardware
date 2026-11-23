import {
  Component,
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { chipPinShortName, connectionsOf, type BoardModel } from '../../lib/board';
import { BoardDrawing } from '../board/BoardDrawing';
import type { LiveSource } from '../board/three/live-context';
import { PartsTray } from '../sim/PartsTray';
import { BOARD_VIEW_EVENT } from '../tour/TourProvider';
import type { BoardSceneHandle } from '../board/three/BoardScene';

const BoardScene = lazy(() =>
  import('../board/three/BoardScene').then((m) => ({ default: m.BoardScene })),
);

type Props = {
  board: BoardModel;
  selectedRefdes: string[];
  hoveredRefdes: string[];
  selectedPin: string | null;
  hoveredPin: string | null;
  markedPads: string[];
  onHoverRefdes: (refdes: string | null) => void;
  onSelectRefdes: (refdes: string) => void;
  onHoverPin: (pinId: string | null) => void;
  onSelectPin: (pinId: string) => void;
  /** Extra words for a part's hover label, e.g. "click again to look inside". */
  partHint?: (refdes: string) => string | undefined;
  /** The running simulation, if any. */
  live?: LiveSource | null;
};

type Tip = { kind: 'part' | 'pin'; id: string; x: number; y: number };

class WebGLFallback extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** One line describing a pin for the hover label: where it goes on a chip, or which header it is on. */
function pinTipText(board: BoardModel, pinId: string): { code: string; text: string } | null {
  const pin = board.pinById.get(pinId);
  if (!pin) return null;
  const chip = connectionsOf(board, pin).find((c) => c.chipPin);
  if (chip?.chipPin)
    return {
      code: pin.label,
      text: `to ${chip.group?.name.split(' ')[0] ?? chip.refdes} ${chipPinShortName(chip.chipPin)}`,
    };
  return { code: pin.label, text: board.groupByRefdes.get(pin.refdes)?.name ?? pin.refdes };
}

export function BoardViewport({
  board,
  selectedRefdes,
  hoveredRefdes,
  selectedPin,
  hoveredPin,
  markedPads,
  onHoverRefdes,
  onSelectRefdes,
  onHoverPin,
  onSelectPin,
  partHint,
  live = null,
}: Props) {
  const scene = useRef<BoardSceneHandle>(null);
  // Tours turn the camera with an event, since the scene loads on its own.
  useEffect(() => {
    const onView = (e: Event) => {
      const view = (e as CustomEvent<string>).detail;
      if (view === 'top') scene.current?.topView();
      else scene.current?.resetView();
    };
    window.addEventListener(BOARD_VIEW_EVENT, onView);
    return () => window.removeEventListener(BOARD_VIEW_EVENT, onView);
  }, []);
  const [tip, setTip] = useState<Tip | null>(null);

  const handleHover = useCallback(
    (refdes: string | null, pointer?: { x: number; y: number }) => {
      onHoverRefdes(refdes);
      setTip((t) =>
        refdes && pointer
          ? { kind: 'part', id: refdes, ...pointer }
          : t?.kind === 'part'
            ? null
            : t,
      );
    },
    [onHoverRefdes],
  );

  const handlePinHover = useCallback(
    (pinId: string | null, pointer?: { x: number; y: number }) => {
      onHoverPin(pinId);
      setTip((t) =>
        pinId && pointer ? { kind: 'pin', id: pinId, ...pointer } : t?.kind === 'pin' ? null : t,
      );
    },
    [onHoverPin],
  );

  let tipContent: { code: string; text: string } | null = null;
  if (tip?.kind === 'part') {
    const g = board.groupByRefdes.get(tip.id);
    const hint = partHint?.(tip.id);
    if (g) tipContent = { code: tip.id, text: hint ? `${g.name}, ${hint}` : g.name };
  } else if (tip?.kind === 'pin') {
    tipContent = pinTipText(board, tip.id);
    const state = live?.pin(tip.id);
    if (tipContent && state?.mode === 'output')
      tipContent = {
        ...tipContent,
        text: `${tipContent.text}, ${state.pwm ? `PWM ${Math.round(state.duty * 100)} %` : state.high ? 'high' : 'low'}`,
      };
  }

  const fallback = (
    <div className="viewport-fallback">
      <BoardDrawing board={board} title={`Line drawing of the ${board.parts.name}`} />
      <p>This browser can't show the 3D board. Use the parts list to explore.</p>
    </div>
  );

  return (
    <div
      className="viewport"
      role="region"
      aria-label={`3D model of the ${board.parts.name}. The parts list gives keyboard access to the same parts.`}
      style={{ cursor: tip ? 'pointer' : 'grab' }}
    >
      <WebGLFallback fallback={fallback}>
        <Suspense fallback={<p className="viewport-loading">Loading the 3D board…</p>}>
          <BoardScene
            ref={scene}
            board={board}
            selectedRefdes={selectedRefdes}
            hoveredRefdes={hoveredRefdes}
            onHover={handleHover}
            onSelect={onSelectRefdes}
            selectedPin={selectedPin}
            hoveredPin={hoveredPin}
            markedPads={markedPads}
            onPinHover={handlePinHover}
            onPinSelect={onSelectPin}
            live={live}
          />
        </Suspense>
      </WebGLFallback>

      {tip && tipContent && (
        <div
          className="viewport-tip"
          style={{ transform: `translate(${tip.x + 14}px, ${tip.y + 14}px)` }}
          aria-hidden="true"
        >
          <span className="mono">{tipContent.code}</span>
          {tipContent.text}
        </div>
      )}

      <PartsTray />

      <div className="viewport-controls">
        <button type="button" onClick={() => scene.current?.resetView()}>
          Angled view
        </button>
        <button type="button" onClick={() => scene.current?.topView()}>
          Top view
        </button>
        <button type="button" onClick={() => scene.current?.bottomView()}>
          Bottom view
        </button>
      </div>
      <p className="viewport-scale" aria-hidden="true">
        Grid squares are 10 mm
      </p>
    </div>
  );
}
