/** Simulated time as "12.345 s", or milliseconds while still short. */
export function formatSimTime(ms: number) {
  return ms < 10_000 ? `${ms.toFixed(1)} ms` : `${(ms / 1000).toFixed(3)} s`;
}
