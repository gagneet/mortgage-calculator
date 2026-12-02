# T009 — Chart plots every period

Status: todo · Priority: P2 · Area: `src/App.js` (balance chart)

## Problem
A weekly 40-year loan gives 2,080 points, and two `calculateAmortization` runs (scenario and baseline) happen on each submit. The x-axis shows the raw period number, which means little to a user.

## Acceptance tests (write first)
- [ ] A pure helper `toYearlyBalances(schedule, frequency)` returns one point per year (the last balance of each year), plus year 0 at the full principal.
- [ ] Weekly, 40 years → 41 points.
- [ ] The chart's x-axis label is "Year". The tooltip reads "Year N".

## Optional
Plot the baseline (no offset/extra) as a second line to show the saving visually. The data for it is already computed.
