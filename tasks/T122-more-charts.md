# T122: Cost breakdown and interest against growth

Status: done · Priority: P3 · Type: Missing · Area: `frontend/components/Charts.tsx`

## What's wrong
Two views are missing: how one year's costs break down, and total interest paid against the gain in value.

## Acceptance tests (write first)
- [x] Breakdown for any chosen year, with and without interest, as sorted bars.
- [x] Line chart of total interest paid, loan balance and gain in value.
- [x] A table holds the same figures, as the other charts do.
- [x] Colours are distinguishable without colour vision, and the text passes contrast checks.

## Implementation
1. `Charts.tsx`: `CostBreakdown({ year, includeInterest })`, a horizontal `BarChart` sorted from largest. The workbook uses pies, but twelve slices can't be read, and bars also fit a phone.
2. `InterestAgainstGrowth({ years })`: total interest, loan balance and gain in value (value less price). Label the lines at their ends and drop the legend at desktop widths.
3. Data is already in `years` and the ledger. No API change.
4. Both use the shared year picker (T110) and a "Chart | Table" switch (T126).
