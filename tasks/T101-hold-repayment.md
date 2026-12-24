# T101: Option to keep paying the same amount when the rate falls

Status: done · Priority: P0 · Type: Missing · Area: `backend/app/calculations/loan.py` `amortise`, `backend/app/models/property.py` `Loan`, `frontend/components/InputPanel.tsx`

## What's wrong
`amortise` resets the repayment at every rate change. Many borrowers leave the direct debit alone when rates fall, so the difference goes to principal. The app can't represent that: `extra_monthly_cents` is one constant, but the extra needed changes at every rate change. Payoff date and total interest are overstated for these borrowers.

## Acceptance tests (write first)
- [x] `loan.repayment_mode: "reset" | "hold"`, default `reset`. Existing tests pass unchanged.
- [x] Hold, reference loan, rate falls to 5% at month 13: every repayment stays $2,997.76, paid off in 291 months, total interest $372,092.59 (within $5). Reset gives 360 months and $472,386.14.
- [x] Hold, rate rises to 7% at month 13: the repayment rises to the new required amount, so the loan never runs past its term.
- [x] UI: under rate changes, "When the rate falls": "Lower my repayment" or "Keep paying the same". The loan section says how much sooner the loan is cleared.
- [x] Optional starting amount, so someone who pays a rounded figure (for example $3,000) can enter it.

## Implementation
1. `models/property.py`, `Loan`: `repayment_mode: Literal["reset", "hold"] = "reset"` and `repayment_cents: Cents = 0`.
2. `loan.py`: replace `amortise` with the version in [ENGINE.md](ENGINE.md). The lines that matter:

```python
required = monthly_payment(scheduled, rate, term_months - month + 1)
paying = max(required, paying) if repayment_mode == "hold" else required
```

   `scheduled` still follows required repayments only, so the CLAUDE.md rule holds.
3. `property.py`, `analyse`: pass the two values to the `rows` call only. `plain` and `scheduled` stay on required repayments, so "interest saved" measures the effect of holding.
4. `lib/api.ts`: add both to `Loan`. `page.tsx`, `startingInputs`: `"reset"` and 0.
5. `InputPanel.tsx`, Loan section, below the rate changes: a `SelectField` "When the rate falls". Show "I pay each month" (`NumberField`, hint: the required amount) only for "Keep paying the same".
6. `Results.tsx`: change "Your extra repayments save" to "Paying more than required saves".

## Notes
Reference loan: $500,000 at 6% over 360 months, required repayment $2,997.76, total interest $579,186.25. CLAUDE.md says never to recalculate from the reduced balance each month. This keeps that rule: hold mode only stops the repayment falling.
