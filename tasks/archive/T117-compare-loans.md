# T117: Compare lenders and work out a refinance

Status: done · Priority: P2 · Type: Missing · Area: new `backend/app/calculations/refinance.py`, new page

## What's wrong
There is no way to compare the current loan with other offers, or to weigh switching costs against the saving.

## Acceptance tests (write first)
- [x] Up to four offers: rate, fixed or variable, term, upfront fees, yearly fees, cashback.
- [x] Switching costs: discharge, registration, title search, valuation, settlement, break cost, and lenders mortgage insurance.
- [x] Shows weekly, fortnightly, monthly and yearly repayments, total cost over 2, 5 and full term, and the month the switch pays for itself.
- [x] Keeps the remaining term the same by default. A longer term is shown as costing more overall even if the repayment is lower.
- [x] Extras (offset, redraw, extra payments allowed) as yes or no.

## Implementation
1. `refinance.py`: `compare(balance_cents, months_left, offers, switching) -> list[dict]`. Build on `amortise`; no new repayment formula.
2. `Offer`: name, rate, fixed_months, revert_rate, term_months, upfront_cents, yearly_cents, cashback_cents, features. A fixed period is a rate change at `fixed_months + 1`.
3. Break-even month: first month where the running total of (current cost - offer cost), less switching costs, is above zero. Cost = interest + fees, not repayments, so a longer term doesn't look like a saving.
4. Endpoint `POST /api/loan/compare`, stateless. Add it to the public routes list in `repolens.toml`.
5. Weekly and fortnightly figures are the monthly repayment x 12 / 52 and / 26, labelled as equivalents.
6. Screen: DESIGN.md, "Compare loans".

## Notes
Needs T105 to fill in the current loan.
