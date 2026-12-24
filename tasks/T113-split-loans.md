# T113: Split loans

Status: done · Priority: P2 · Type: Missing · Area: `backend/app/calculations/loan.py`, `backend/app/models/property.py`, `backend/app/calculations/property.py`

## What's wrong
One loan only. Fixed and variable splits, or two accounts at different rates, can't be modelled.

## Acceptance tests (write first)
- [x] `loans: [Loan]`, one to four, each with its own rate, term, changes and extras. The current single `loan` payload still works.
- [x] $400,000 at 6% plus $100,000 at 5.5%: required repayments $2,398.21 + $567.79.
- [x] Combined totals equal the sum of the parts. Loan to value uses the combined amount.
- [x] UI: enter a split as a percentage or an amount.

## Implementation
1. `AnalysisRequest.loans: list[Loan]`, 1 to 4. Keep `loan` as a deprecated alias: a validator accepts exactly one of the two.
2. `analyse` runs `amortise` for each and adds the monthly arrays in the ledger. Return `loan` (combined) and `loans[]` (each summary and schedule).
3. Combined "paid off" is the latest date. Rate including fees is worked out per loan, not averaged.
4. Fees, insurance and lump sums belong to a loan. Loan to value uses the sum.
5. UI: tabs inside the Loan section ("Loan 1", "Loan 2", "Add a split"). "Split by" percentage keeps the total fixed.
6. Do this after T101, T102, T106 and T114, so the engine is only reworked once.

## Notes
The deduction maths works on combined monthly interest and principal, so `after_tax` should need little change.
