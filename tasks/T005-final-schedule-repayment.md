# T005 — Last schedule entry overstates the repayment

Status: done (2026-12-02) · Priority: P0 · Area: `src/utils/mortgage.js` (`calculateAmortization`)

## Problem
`principalPaid` is capped at the remaining balance, but the entry still records `repayment: effectiveRepayment`, the full scheduled amount.
Evidence: a $10,000 loan at 6% over 1 year, monthly, with $3,000 extra per period. The schedule's repayments sum to **$11,581.98**, but `totalPaid` is **$10,092.74**. The final row shows $3,860.66 paid when only $2,371.42 was due.
Any later CSV export or "total repaid" built from the schedule will be wrong.

## Acceptance tests (write first)
- [x] For each frequency, and with and without extra/offset: `sum(schedule[].repayment) ≈ totalPaid` (within 1 cent per period, to allow for rounding).
- [x] For every row: `repayment ≈ interestPaid + principalPaid`.
- [x] The final row's balance is 0.

## Fix
Record `repayment: roundToCents(interest + principalPaid)`. One line.
