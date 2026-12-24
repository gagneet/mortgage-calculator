# T135: The minimum repayment ignores what is really owed

Status: done · Priority: P0 · Type: Bug · Area: `backend/app/calculations/loan.py` `amortise`, `CLAUDE.md`

## What's wrong
At a rate change, `amortise` sets the required repayment from `scheduled`, the balance if nothing extra had ever been paid. A lender uses the real balance. Checked against one real loan with extra repayments: at all six rate changes the lender's minimum matched the real-balance formula to the dollar, and the app was $36 to $94 a month too high.

The error compounds. Each rise pushes the assumed repayment up, so the loan appears to clear about two years early and lifetime interest is understated by tens of thousands of dollars.

## Acceptance tests (write first)
Loan $500,000, 6%, 360 months, first repayment 4 July 2024, `hold` at $3,200, $10,000 lump sum in month 6, 6.5% from month 13, 7.5% from month 25.

| | Today | Correct |
|---|---|---|
| Required, month 13 | $3,156.82 | **$3,075.01** |
| Required, month 25 | $3,478.11 | **$3,376.96** |
| Paid off | 2051-12-04 | **2054-06-04** |
| Total interest | $650,480.35 | **$721,450.99** |

- [x] The figures above.
- [x] With no extras, lump sums or offset, every existing result is unchanged.
- [x] With a statement, the projection starts from the last known balance and the current rate.
- [x] A rate change doesn't alter how much can be redrawn. Same loan, asking for $50,000 back in month 14: **$13,024.14** is redrawn, as today.
- [x] A redraw raises the next minimum. Taking $5,000 back in month 14 makes month 25 **$3,414.58**.

## Implementation
1. Keep `scheduled` as it is, because it sets how much can be redrawn. Give it its own repayment, `planned`, starting equal to `required`. In the rate-change branch of `amortise`:

```python
if not interest_only and (month in rates or month == interest_only_months + 1 > 1):
    left = term_months - month + 1
    required, planned = monthly_payment(balance, rate, left), monthly_payment(scheduled, rate, left)
```

2. Use `planned` instead of `required` where `scheduled` is paid down and in the `balance > scheduled + required / 4` check. In the branch below that check, set both.

   Don't write `scheduled = balance` at a rate change: that would cut the available redraw to nothing. The version here was tried on a copy at `341794c`. All six backend test modules passed, and it gave the figures above.
3. Update the `amortise` docstring, the glossary text on screen, and this rule in `CLAUDE.md`: "The required repayment is set at the start and at each rate change, ignoring extras". New rule: "set at the start and at each rate change, from the balance owed that day. Extras between changes don't alter it."
4. `stress` already uses the real balance, so afterwards the first stress row and the required repayment should agree. Add that as a test.

## Notes
Lenders tell customers a new minimum weeks before it starts. While someone holds a higher repayment that delay doesn't matter. See T147 for when it does.
