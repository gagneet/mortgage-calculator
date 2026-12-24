# T116: Weekly and fortnightly repayments

Status: done · Priority: P3 · Type: Missing · Area: `backend/app/calculations/loan.py`, `frontend/components/InputPanel.tsx`

As built: the reference figures were estimates. Tests are pinned to an independent day count instead ($451,801.67 of interest for half the monthly repayment each fortnight).

## What's wrong
Repayments are monthly only.

## Acceptance tests (write first)
- [x] Fortnightly at half the monthly repayment on the reference loan: $1,498.88 a fortnight, about 638 payments (24.5 years), interest about $455,128.
- [x] True fortnightly (same yearly cash) is a separate choice and doesn't claim the same saving.
- [x] Yearly tables still line up with tax years.

## Implementation
1. `Loan.frequency: Literal["monthly", "fortnightly", "weekly"]` and `accelerated: bool = True`.
2. Don't make `amortise` run on 26 periods: every table is monthly. With daily interest (T106), generate the payment dates, and give the engine more than one payment in a period. Rows stay monthly.
3. Accelerated: half (or a quarter) of the monthly repayment each time. True: yearly cash divided by 26 or 52.
4. Requires daily interest. Selecting it switches the basis and says so.
5. Expect figures near the reference in the tests, not equal to it: that reference uses `rate / 26`.

## Notes
Reference loan: $500,000 at 6% over 360 months, required repayment $2,997.76, total interest $579,186.25.
