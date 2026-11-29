// Deterministic pseudo-random numbers for world generation.
// The same seed always grows the same seven islands, so screenshots, the
// selftest and the dossier are reproducible.

/** Mulberry32: a small, fast, seeded uint32 generator. */
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stable integer hash for per-block colour variation. */
export function hash3(x, y, z) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Pick one item from an array using a deterministic rng. */
export function pick(rng, list) {
  return list[Math.floor(rng() * list.length) % list.length];
}
