// Seeded PRNG so simulations are reproducible. mulberry32 + Box–Muller.
// ponytail: not numpy's PCG64, so runs match the Python reference statistically, not draw-for-draw.
export const createRng = (seed = 42) => {
  let state = seed >>> 0;
  let spareNormal = null;

  const random = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const standardNormal = () => {
    if (spareNormal !== null) {
      const value = spareNormal;
      spareNormal = null;
      return value;
    }
    let u = 0;
    while (u === 0) u = random();
    const v = random();
    const radius = Math.sqrt(-2 * Math.log(u));
    spareNormal = radius * Math.sin(2 * Math.PI * v);
    return radius * Math.cos(2 * Math.PI * v);
  };

  return {
    random,
    normal: (mean, sd) => mean + sd * standardNormal(),
    uniform: (lo, hi) => lo + (hi - lo) * random(),
  };
};
