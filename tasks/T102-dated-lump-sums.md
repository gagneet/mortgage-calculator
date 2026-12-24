# T102: One-off extra payments and redraws on a date

Status: todo · Priority: P0 · Type: Missing · Area: `backend/app/calculations/loan.py`, `backend/app/models/property.py`, `frontend/components/InputPanel.tsx`

## What's wrong
Only a constant monthly extra exists. A lump sum at settlement, a tax refund paid in, or a redraw can't be entered.

## Acceptance tests (write first)
- [ ] `loan.lump_sums: [{month, amount_cents}]`; a negative amount is a redraw. Maximum 100.
- [ ] Reference loan with $10,000 in month 6: 342 months, total interest $533,275.63 (within $5).
- [ ] A lump sum larger than the balance clears the loan and never goes below zero. A redraw can't take the balance above the scheduled balance.
- [ ] The schedule table shows the lump sum in its own column, and it counts in cash flow for that year.
- [ ] `interestSaved` in `Results.tsx` includes lump sums.

## Implementation
1. `models/property.py`:

```python
class LumpSum(Strict):
    """A one-off payment, or a redraw when negative."""
    month: Optional[int] = Field(None, ge=1, le=600)
    date: Optional[date] = None
    amount_cents: int = Field(ge=-100_000_000_000, le=100_000_000_000)
    # model_validator: exactly one of month and date
```

   Import `date` as `Date` to avoid the field shadowing the type.
2. `loan.py`: [ENGINE.md](ENGINE.md) handles both forms, caps payments at the balance and caps month-based redraws at the scheduled balance. **Add the same cap for dated redraws**, which the reference doesn't have.
3. Each row gains `lump_sum_cents`. `closing = opening + interest - payment - lump_sum`.
4. `property.py`: `cash_flow = rent - costs - interest - principal - lump_sum`. `returns.py`: subtract it from `flows`, or the return on cash is overstated.
5. UI: an editable table (date, amount, "Paid in" or "Redrawn", remove) that shares its component with T108. Show the total under it.

## Notes
Reference loan: $500,000 at 6% over 360 months, required repayment $2,997.76, total interest $579,186.25. The lump sum is applied after that month's repayment. Works with T101 and T108 (dates).
