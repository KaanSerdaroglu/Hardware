import type { Ranked } from './keywords';

/**
 * Passage vectors as written by tools/ask/build.py: `count` little-endian float32 scales, then
 * `count × dimensions` int8 values. A passage's vector ≈ scale × its int8 values.
 */
export type VectorIndex = {
  count: number;
  dimensions: number;
  scales: Float32Array;
  values: Int8Array;
};

export function parseVectors(buffer: ArrayBuffer, count: number, dimensions: number): VectorIndex {
  const expected = count * 4 + count * dimensions;
  if (buffer.byteLength !== expected)
    throw new Error(`vectors.bin is ${buffer.byteLength} bytes, expected ${expected}`);
  // Read through a DataView so the little-endian file is read correctly on any machine.
  const scales = new Float32Array(count);
  const view = new DataView(buffer);
  for (let i = 0; i < count; i++) scales[i] = view.getFloat32(i * 4, true);
  return {
    count,
    dimensions,
    scales,
    values: new Int8Array(buffer, count * 4, count * dimensions),
  };
}

/** Meaning search: similarity of the (unit-length) question vector with every passage. */
export function denseSearch(index: VectorIndex, query: Float32Array, limit: number): Ranked {
  const { count, dimensions: d, scales, values } = index;
  const scores = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    let dot = 0;
    const base = i * d;
    for (let j = 0; j < d; j++) dot += query[j]! * values[base + j]!;
    scores[i] = scales[i]! * dot;
  }
  return topK(scores, limit);
}

function topK(scores: Float64Array, limit: number): Ranked {
  const order = Array.from(scores.keys()).sort((a, b) => scores[b]! - scores[a]! || a - b);
  return order.slice(0, limit).map((i) => [i, scores[i]!]);
}

/** Reciprocal rank fusion: score = Σ 1 / (k + rank), rank counted from 1. Ties → lower index. */
export function fuse(rankings: Ranked[], k: number, limit: number): number[] {
  const fused = new Map<number, number>();
  for (const ranking of rankings)
    ranking.forEach(([i], r) => fused.set(i, (fused.get(i) ?? 0) + 1 / (k + r + 1)));
  return [...fused.entries()]
    .sort((x, y) => y[1] - x[1] || x[0] - y[0])
    .slice(0, limit)
    .map(([i]) => i);
}
