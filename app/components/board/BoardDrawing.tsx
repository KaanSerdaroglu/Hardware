import { useMemo } from 'react';
import type { BoardModel } from '../../lib/board';

type Props = { board: BoardModel; title: string; className?: string };

/**
 * A flat line drawing of the board, generated from the same CAD data as the 3D model:
 * outline, silkscreen and the footprint of every part.
 */
export function BoardDrawing({ board, title, className }: Props) {
  const { geometry } = board;
  const { minX, maxY, width, height, outline, footprints } = useMemo(() => {
    const xs = geometry.outline.map((p) => p[0]);
    const ys = geometry.outline.map((p) => p[1]);
    const minX = Math.min(...xs);
    const maxY = Math.max(...ys);
    // Parts such as the USB connector overhang the board edge, so widen the frame a little.
    const pad = 12;
    return {
      minX: minX - pad,
      maxY: maxY + 4,
      width: Math.max(...xs) - minX + pad + 4,
      height: maxY - Math.min(...ys) + 8,
      outline: geometry.outline.map(([x, y]) => `${x},${-y}`).join(' '),
      footprints: geometry.parts
        .filter((p) => p.side === 'top' && p.package !== 'SJ')
        .map((p) => ({ ...p, w: p.bounds[2] - p.bounds[0], h: p.bounds[3] - p.bounds[1] })),
    };
  }, [geometry]);

  return (
    <svg
      className={className}
      viewBox={`${minX} ${-maxY} ${width} ${height}`}
      role="img"
      aria-label={title}
    >
      <polygon
        points={outline}
        fill="none"
        stroke="var(--ink)"
        strokeWidth={0.45}
        strokeLinejoin="round"
      />
      <g stroke="var(--ink-muted)" strokeWidth={0.18} strokeLinecap="round" opacity={0.55}>
        {geometry.silkLines.map(([x1, y1, x2, y2], i) => (
          <line key={i} x1={x1} y1={-y1} x2={x2} y2={-y2} />
        ))}
      </g>
      <g fill="none" stroke="var(--ink)" strokeWidth={0.3}>
        {footprints.map((p) => (
          <rect
            key={p.refdes}
            x={p.bounds[0]}
            y={-p.bounds[3]}
            width={p.w}
            height={p.h}
            rx={0.4}
            transform={`translate(${p.x} ${-p.y}) rotate(${-p.rot})`}
          />
        ))}
      </g>
      <g fill="var(--gold)">
        {geometry.holes.map((h, i) => (
          <circle
            key={i}
            cx={h.x}
            cy={-h.y}
            r={h.drill / 2 + 0.5}
            fill="none"
            stroke="var(--gold)"
            strokeWidth={0.5}
          />
        ))}
      </g>
    </svg>
  );
}
