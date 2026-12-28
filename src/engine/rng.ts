// Deterministic mulberry32 PRNG for reproducible engine & worker simulation.

export const DEFAULT_RNG_SEED = 0x6d2b79f5

export function nextRandom(state: { rngSeed: number }): number {
  let t = (state.rngSeed + 0x6d2b79f5) >>> 0
  state.rngSeed = t
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export function createSeededRng(state: { rngSeed: number }): () => number {
  return () => nextRandom(state)
}
