/**
 * Round axis ticks (in cents) from 0 up past `max`, e.g. max $3,400 →
 * $0, $1K, $2K, $3K, $4K. Steps are 1, 2, 2.5 or 5 × a power of ten.
 */
export function niceTicks(max: number, target = 4): number[] {
  if (!(max > 0)) return [0, 10_000, 20_000, 30_000, 40_000];
  const raw = max / target;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step =
    [1, 2, 2.5, 5, 10].map((n) => n * magnitude).find((s) => s >= raw) ??
    10 * magnitude;
  const top = Math.ceil(max / step) * step;
  return Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
}
