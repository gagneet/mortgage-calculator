# T014 — No interest-only period

Status: todo · Priority: P3 · Area: `src/utils/mortgage.js`

## Problem
Investor loans often start with 1–5 years interest-only. The engine cannot model this.

## Acceptance tests (write first)
- [ ] `interestOnlyYears: 5` → for the first 5 years of periods, `principalPaid === 0` and `repayment === interest`. After that, the P&I repayment is recalculated over the remaining term.
- [ ] Total interest is greater than the equivalent P&I loan.

## Notes
Do this only if the investment-property use case (see the untracked `au_property_monte_carlo*` work) comes into this app. Otherwise mark it `wontfix`.
