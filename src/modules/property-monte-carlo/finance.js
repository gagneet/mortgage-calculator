// Numeric helpers ported from python/utils.py.

export const clippedNormal = (rng, mean, sd, lo, hi) => {
  let x = mean;
  for (let i = 0; i < 30; i += 1) {
    x = rng.normal(mean, sd);
    if (x >= lo && x <= hi) return x;
  }
  return Math.min(hi, Math.max(lo, x));
};

export const meanRevertingNext = (rng, current, { longRunMean, meanReversion, sd, floor, ceiling }) =>
  clippedNormal(rng, current + meanReversion * (longRunMean - current), sd, floor, ceiling);

/** Annual P&I payment on `principal` over `yearsRemaining` at `annualRate` (decimal). */
export const annualPayment = (principal, annualRate, yearsRemaining) => {
  if (principal <= 0 || yearsRemaining <= 0) return 0;
  if (Math.abs(annualRate) < 1e-9) return principal / yearsRemaining;
  const growth = (1 + annualRate) ** yearsRemaining;
  return (principal * annualRate * growth) / (growth - 1);
};

/** IRR by bisection; NaN when no sign change is found. */
export const irr = (cashflows, lo = -0.95, hi = 1.5) => {
  const npv = (rate) => cashflows.reduce((sum, cf, i) => sum + cf / (1 + rate) ** i, 0);
  let fLo = npv(lo);
  let fHi = npv(hi);
  let bracketed = fLo * fHi <= 0;
  for (let i = 0; i < 20 && !bracketed; i += 1) {
    hi *= 1.5;
    fHi = npv(hi);
    bracketed = fLo * fHi <= 0;
  }
  if (!bracketed) return NaN;

  for (let i = 0; i < 100; i += 1) {
    const mid = (lo + hi) / 2;
    const fMid = npv(mid);
    if (Math.abs(fMid) < 1e-7) return mid;
    if (fLo * fMid <= 0) {
      hi = mid;
    } else {
      lo = mid;
      fLo = fMid;
    }
  }
  return (lo + hi) / 2;
};

/** Share of values meeting `predicate`, ignoring NaN (e.g. an IRR with no sign change). NaN when nothing is valid. */
export const shareOf = (values, predicate) => {
  const valid = values.filter((v) => !Number.isNaN(v));
  return valid.length ? valid.filter(predicate).length / valid.length : NaN;
};

/** Linear-interpolated quantile, same as pandas `Series.quantile` (NaN values ignored). */
export const quantile = (values, q) => {
  const sorted = values.filter((v) => !Number.isNaN(v)).sort((a, b) => a - b);
  if (sorted.length === 0) return NaN;
  const position = (sorted.length - 1) * q;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower);
};
