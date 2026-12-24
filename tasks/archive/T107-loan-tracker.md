# T107: Track the real loan against the plan

Status: done · Priority: P1 · Type: Missing · Area: new `backend/app/calculations/tracker.py`, new `frontend/components/Tracker.tsx`

## What's wrong
The app projects from day one and can't take what actually happened: interest charged, repayments, extra payments, dishonours, redraws and rate notices. After a year or two the projection has drifted from the real balance.

## Acceptance tests (write first)
- [x] Enter or paste rows of date, type (interest, repayment, extra, redraw, dishonour, fee, rate change) and amount. CSV import with a preview.
- [x] Shows the running balance, principal and interest to date, and how far ahead of the bank's minimum the borrower is.
- [x] Flags any interest charge more than $1 from the daily calculation (T106), and any row where the balance doesn't follow.
- [x] The projection starts from the latest real balance and rate, not the original loan.
- [x] Rows are saved with the scenario (T105) in the browser only.

## Implementation
Do this in three commits.

1. **Rows and balance.** `tracker.py`: `reconcile(opening_cents, opened, rates, rows) -> {rows, balance_cents, principal_cents, interest_cents, ahead_cents}`. Row types: `interest`, `fee` and `redraw` add to the balance; `repayment` and `extra` reduce it; `dishonour` reverses a repayment. New endpoint `POST /api/property/reconcile`: add it to `[scan.security.public_routes]` in `repolens.toml` with its reason, or the gate fails.
2. **Checks.** For each `interest` row, accrue daily since the last one, using the T106 code. Return `expected_cents` and `difference_cents`. A redraw that later interest ignores shows up here as a repeated difference, so say "The bank's interest suggests this redraw didn't happen".
3. **Projection.** `Loan.balance_override: {date, balance_cents}`: `amortise` starts there with the remaining term, and earlier years come from the actual rows.

CSV import: read in the browser. Map columns by header, accept `Debit`/`Credit` or one signed column, and accept `DD/MM/YYYY`. Show the first 10 rows and the resulting balance before saving.

Screen: DESIGN.md, "Track". Ahead of schedule = scheduled balance on required repayments minus actual balance.

## Notes
Needs T105 and T106. Biggest single feature here, so split it: rows and balance first, checks second, projection third.
