# T115: Offset account

Status: done · Priority: P2 · Type: Missing · Area: `backend/app/calculations/loan.py`, `backend/app/models/property.py`, `backend/app/calculations/returns.py`

## What's wrong
No offset balance, although the previous app had one. An offset also differs from paying extra for an investor: the money stays available, and the deductible debt isn't reduced.

## Acceptance tests (write first)
- [x] `loan.offset_cents` with an optional monthly deposit.
- [x] Reference loan, constant $20,000 offset: 330 months, total interest $489,152.77 (within $5).
- [x] Interest never goes below zero when the offset is larger than the loan.
- [x] Offset money is counted as the owner's cash, not as a cost, in the sale result.
- [x] A redraw used for private spending is flagged as making part of the interest non-deductible.

## Implementation
1. `Loan.offset_cents` and `offset_monthly_cents`. The engine has a constant offset; add the monthly deposit as `offset += offset_monthly_cents` after each repayment.
2. Interest: `max(0, balance - offset)`. The balance and principal are unaffected, so a repayment covers more principal.
3. `returns.py`: deposits leave the owner's pocket and come back on sale with no tax. Add the starting offset to the cash put in and the final offset to cash in hand. Don't show it as a cost.
4. Interest deductions follow the lower interest without further changes.
5. UI, Loan section: "Offset account balance" and "Added each month". Results: "The offset saves $X in interest".

## Notes
Reference loan: $500,000 at 6% over 360 months, required repayment $2,997.76, total interest $579,186.25.
