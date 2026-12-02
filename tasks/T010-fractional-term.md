# T010 — Fractional loan terms are accepted

Status: todo · Priority: P2 · Area: `src/App.js` (`getValidationErrors`), `src/utils/mortgage.js`

## Problem
Validation only checks `0 < termYears ≤ 40`. A value of 25.5 gives a non-integer `totalPeriods`. `calculateRepayment` then uses the fractional exponent while the loop runs `floor(totalPeriods)` periods, so the two disagree slightly.

## Acceptance tests (write first)
- [ ] `getValidationErrors({ ...valid, termYears: 25.5 })` returns a `termYears` error (whole years only). Alternatively, if months support is chosen, add `termMonths` and test it instead.
- [ ] `calculateAmortization` with `years: 25.5` either throws or rounds. Document which.

## Notes
Whole years is the lazy and adequate choice. Real loans in AU are quoted in whole years.
