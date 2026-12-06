/** Small deterministic helpers: the simulation never reads the wall clock. */
export function normaliseSeed(seed: number = 42): number {
  return Number.isFinite(seed) ? Math.trunc(seed) >>> 0 : 42;
}

export function seededRandom(seed: number): () => number {
  let value = normaliseSeed(seed);
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(value ^ (value >>> 15), value | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

export function rounded(value: number, precision: number = 2): number {
  const factor = 10 ** precision;
  return Math.round(value * factor) / factor;
}
