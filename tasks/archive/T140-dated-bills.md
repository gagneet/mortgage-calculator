# T140: Enter bills by date, and costs that start or stop

Status: done · Priority: P1 · Type: Missing · Area: `models/property.py` `CostLine`, `ledger.py` `cost_months`, `CostInputs.tsx`

## What's wrong
Real costs don't fit one yearly amount with growth. In a new building, strata levies can move from half-yearly to quarterly, jump after the first budget and come with special levies. Adding bills up by tax year by hand is slow and easy to get wrong, especially when a bill is issued in June and due in August.

## Acceptance tests (write first)
- [x] `bills: [{date, amount_cents, note, one_off}]` on a cost line. Bills due 16 July 2025 $1,600, 20 October 2025 $400 and 31 January 2026 $400 give **$2,400** for 2025-26.
- [x] A bill marked `one_off` counts in its own year and never changes the forecast.
- [x] A line can have a new amount from a date: `changes: [{from, amount_cents, times_a_year}]`. Growth restarts from the latest one.
- [x] A line with an end date stops.
- [x] Bills show in the months they are due, in the monthly report and the export.
- [x] Entering both a yearly real amount and bills for the same year is refused, with a message naming the year.

## Implementation
1. Build the planned months from `changes`, then add bills by month, then `actuals`. All three end in the same `out` array in `cost_months`.
2. A tax year that contains regular bills and has ended uses the bills only. The current year uses bills to date plus the plan for the months left.
3. UI: a small table under each cost with date, amount, note and "One-off". Reuse the paste box from the tracker.
4. Export and import the new fields. Give both a default in `lib/defaults.ts`.

## As built
- A new amount uses `date`, like every other dated row, not `from`. `amount_cents` is for a whole year, like the line itself.
- A bill dated before settlement is refused, with a pointer to Settlement adjustments.
- In a year that hasn't ended, the plan's bills for the months left are added to the real ones. If the plan is due in other months than the real bills, set the month a bill is due in.
