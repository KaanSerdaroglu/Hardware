const ROW_H = 26;
/** Drawing units per slot; the drawing stretches to the row's width. */
const UNIT = 8;

const show = (v: number | null) => (v === null ? 'x' : String(v));

/**
 * One signal, one value per slot: a line for a single bit, a band with its values for a bus.
 * `slots` is the axis length (at least the number of values); `marks` are slots to highlight.
 */
export function WaveDraw({
  values,
  bits,
  slots = values.length,
  marks = [],
}: {
  values: (number | null)[];
  bits: number;
  slots?: number;
  marks?: number[];
}) {
  const W = Math.max(1, slots) * UNIT;
  const x = (i: number) => i * UNIT;
  const markRects = marks.map((m) => (
    <rect key={`m${m}`} className="wave-mark" x={x(m)} y={0} width={UNIT} height={ROW_H} />
  ));
  if (bits === 1) {
    let line = '';
    let unknown = '';
    let prevY: number | null = null;
    values.forEach((v, i) => {
      if (v === null) {
        unknown += `M${x(i)} ${ROW_H / 2}H${x(i + 1)}`;
        prevY = null;
        return;
      }
      const y = v ? 4 : ROW_H - 4;
      line += prevY === null ? `M${x(i)} ${y}` : prevY !== y ? `V${y}` : '';
      line += `H${x(i + 1)}`;
      prevY = y;
    });
    return (
      <svg
        className="wave"
        viewBox={`0 0 ${W} ${ROW_H}`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {markRects}
        <path className="wave-line" d={line} vectorEffect="non-scaling-stroke" />
        <path className="wave-x" d={unknown} vectorEffect="non-scaling-stroke" />
      </svg>
    );
  }
  // A bus: one band per run of equal values, with the value laid over it as text, because the
  // drawing is stretched.
  const runs: { from: number; to: number; v: number | null }[] = [];
  values.forEach((v, i) => {
    const last = runs.at(-1);
    if (last && last.v === v) last.to = i + 1;
    else runs.push({ from: i, to: i + 1, v });
  });
  return (
    <>
      <svg
        className="wave wave-bus"
        viewBox={`0 0 ${W} ${ROW_H}`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {markRects}
        {runs.map((r, i) => {
          const a = x(r.from);
          const b = x(r.to);
          const e = Math.min(2, (b - a) / 3);
          return (
            <path
              key={i}
              className={r.v === null ? 'wave-x' : 'wave-line'}
              d={`M${a + e} 4H${b - e}L${b} ${ROW_H / 2}L${b - e} ${ROW_H - 4}H${a + e}L${a} ${ROW_H / 2}Z`}
              vectorEffect="non-scaling-stroke"
            />
          );
        })}
      </svg>
      {/* Values only where the band has room for them (at least 3 % of the row). */}
      {runs
        .filter((r) => (r.to - r.from) / Math.max(1, slots) >= 0.03)
        .map((r, i) => (
          <span
            key={i}
            className="wave-value mono"
            aria-hidden="true"
            style={{
              left: `${(x(r.from) / W) * 100}%`,
              width: `${((x(r.to) - x(r.from)) / W) * 100}%`,
            }}
          >
            {show(r.v)}
          </span>
        ))}
    </>
  );
}
