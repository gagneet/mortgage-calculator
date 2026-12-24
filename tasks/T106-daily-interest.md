# T106: Daily interest option that matches a bank statement

Status: done · Priority: P1 · Type: Missing · Area: `backend/app/calculations/loan.py`

## What's wrong
Interest is `balance * rate / 12`. Australian lenders usually accrue daily on the actual balance and charge monthly, so no month matches the statement. Yearly totals are close, but reconciling (T107) is impossible.

## Acceptance tests (write first)
- [x] `loan.interest_basis: "monthly" | "daily"`, default `monthly`. Existing tests unchanged.
- [x] $500,000 at 6%, drawn 4 June, first repayment 4 July: month 1 (30 days) charges $2,465.75. Month 2 (31 days) charges $2,545.23 on the lower balance. Monthly mode charges $2,500.00 in month 1.
- [x] A rate change or lump sum in the middle of a month accrues at each rate or balance for the right number of days.
- [x] Days are counted from the previous charge date up to, not including, the current one. The divisor is 365, including in leap years.

## Implementation
1. `Loan.interest_basis: Literal["monthly", "daily"] = "monthly"`.
2. Use the daily branch in [ENGINE.md](ENGINE.md). It cuts the period at every payment and rate change, and accrues each piece:

```python
accrued += max(0, balance - offset_cents) * rate_on(a) * (b - a).days / 365
```

3. Round once per charge, as lenders do. Don't round each day.
4. `funded` is the settlement date from T104. Without it, month 1 has the wrong number of days.
5. Required repayments still use the monthly formula, because lenders quote them that way. The last repayment therefore differs by a few dollars, and the loan may need one small extra row at the end of the term. Test that the balance ends at zero.
6. UI: Loan section, "Interest is worked out": "Monthly (simple)" or "Daily, like a bank statement".

## Notes
Proven: with this method the reference engine cleared the workbook loan in the same month as the workbook, with yearly interest within $5 for all 28 years.
