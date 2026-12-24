# T104: Settlement date is separate from the first repayment

Status: done · Priority: P0 · Type: Bug · Area: `backend/app/models/property.py`, `backend/app/calculations/returns.py` `after_tax`, `backend/app/calculations/loan.py`

As built: the default settlement gives a new purchase one more month in its first tax year than before.

## What's wrong
`loan.start_date` is labelled "First repayment" but is also used as the day ownership starts: tax years, depreciation months, stamp duty deduction and the selling date all run from it. Settling in June with a first repayment in July moves the ACT stamp duty deduction into the wrong tax year and loses the June depreciation claim.

## Acceptance tests (write first)
- [x] `purchase.settlement_date`, default one month before the first repayment. `contract_date` can't be after it.
- [x] Settle 4 June 2024, first repayment 4 July 2024: the first tax year is 2023-24 with a part-year, the ACT duty deduction is in 2023-24, and month 1 of the schedule is still July 2024.
- [x] Tax is grouped by months of ownership counted from settlement, so a June settlement gives a one-month 2023-24. In daily mode (T106), interest is also split at 30 June by days.
- [x] Building depreciation in the first year is by months owned. A quantity surveyor's schedule (T109) is exact.
- [x] Optional "first rented" date, so rent and deductions don't start before the property is available to rent.

## Implementation
1. `models/property.py`, `Purchase`: `settlement_date: Optional[Date] = None` and `first_rented_date: Optional[Date] = None`. Validate contract <= settlement <= first repayment, and rented >= settlement.
2. `routes/property.py`: `settled = bought.settlement_date or loan.start_date - relativedelta(months=1)`. Pass `start=settled` to `after_tax`, and add both names to the `exclude` set, because the rest of `Purchase` is unpacked into its arguments.
3. No change is needed inside `after_tax`: month k of ownership ends at repayment k. Checked: a 4 June 2024 settlement puts the stamp duty deduction in 2023-24.
4. `contract_date` defaults to the settlement date, not the first repayment.
5. `first_rented_date`: zero the rent before it. Costs before it still count as cash. Deduct them only if the property was available to rent, and say so in the hint.
6. Pass `funded=settled` to `amortise` for T106.
7. UI, Buying costs: "Settlement" date below "Contract signed". Move "First repayment" to sit directly after it in reading order.
8. The default changes existing results by a month. Update only the tests that relied on the old meaning, and explain each one in the commit.

## Notes
`tests/test_tax.py` has worked examples that must not move.
