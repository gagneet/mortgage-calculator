# T108: Rate changes by date, more than ten, and no silent duplicates

Status: done · Priority: P1 · Type: Bug + missing · Area: `frontend/components/InputPanel.tsx`, `backend/app/calculations/loan.py`, `backend/app/models/property.py`

## What's wrong
Three problems. Changes are entered as a loan month number, while lenders give a date. The page stops at 10 changes although the API takes 50. Two changes in the same month are accepted, and the last one silently wins.

## Acceptance tests (write first)
- [x] Enter a date. It applies from that day in daily mode, and from the first repayment on or after it in monthly mode. The UI shows that repayment's month. The API accepts a date or a month, not both.
- [x] The page allows 50 changes, in a compact table sorted by date.
- [x] Duplicate months return 422 with a clear message, and the page marks the row.
- [x] Add change by +0.25 or -0.25 as well as by new rate.
- [x] Optional: cash rate history plus the borrower's margin fills in past changes. Store the history as a dated data file with its RBA source.

## Implementation
1. `RateChange`: `month: Optional[int]`, `date: Optional[Date]`, validator for exactly one.
2. `loan.py`: `month_of()` in [ENGINE.md](ENGINE.md) maps a date to the first repayment on or after it. Resolve dates once in the route, before the three `amortise` calls.
3. Duplicates: validate in `AnalysisRequest`, after dates are resolved. Raise `ValueError("Two rate changes fall in <month>")`; FastAPI turns it into a 422. In daily mode two changes in one month are allowed.
4. `api.ts`: `analyse()` must turn a 422 body into `{path, message}`. Today the page shows one general error.
5. UI: replace the stacked cards with one compact editable table: Date · Change · New rate · Remove. Typing in Change fills New rate, and the reverse. Sort on blur, not while typing.
6. Raise the page limit from 10 to 50.
7. Cash rate history: `backend/app/data/cash_rate.json` as `[{date, rate}]` with a `source` and `checked` date, served from `/options`. "Fill from cash rate" asks for the margin and adds the changes since settlement. The lender's date can differ from the RBA's, so the rows stay editable.

## Notes
`rates = {c["month"]: c["rate"] ...}` in `amortise` is where duplicates disappear.
