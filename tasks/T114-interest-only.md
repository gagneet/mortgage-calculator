# T114: Interest-only period

Status: done · Priority: P2 · Type: Missing · Area: `backend/app/calculations/loan.py`, `backend/app/models/property.py`, `frontend/components/InputPanel.tsx`

## What's wrong
Investor loans often start with one to five interest-only years. This was T014 in the old app and wasn't carried over.

## Acceptance tests (write first)
- [x] `loan.interest_only_months`, default 0, less than the term.
- [x] Reference loan, 60 months: $2,500.00 a month, then $3,221.51. Total interest $616,450.99 (within $5).
- [x] A rate change during the period changes the interest-only repayment.
- [x] The page shows the repayment after the period next to the first one.
- [x] The stress table shows both.

## Implementation
1. `Loan.interest_only_months: int = Field(0, ge=0, le=180)`, and less than `term_months`.
2. [ENGINE.md](ENGINE.md) charges interest only, then sets the repayment once from the scheduled balance over the months left.
3. `summarise`: add `payment_after_interest_only_cents`. `first_payment_cents` alone is misleading for these loans.
4. `analyse`, stress: work out both repayments for each rate.
5. UI: `SelectField` "Interest-only period": None, 1 to 5, 7, 10 years.
6. The schedule table labels the first principal and interest repayment.

## Notes
Reference loan: $500,000 at 6% over 360 months, required repayment $2,997.76, total interest $579,186.25.
