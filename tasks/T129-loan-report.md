# T129: Loan report

Status: done · Priority: P1 · Type: Report · Area: new `components/reports/LoanReport.tsx`

## What's wrong
The workbook compares the loan as planned with the loan as paid: scheduled payments, extras, balance, days in the month, and a summary of time and interest saved. The site has one flat 360-row table and doesn't show the plan beside it.

## Acceptance tests (write first)
- [x] Summary: required repayment, what you pay, cleared date, total interest, and the time and interest saved against required repayments.
- [x] Chart: balance as planned and as paid, with markers for rate changes and lump sums.
- [x] Table by tax year that opens to months: Date · Rate · Opening · Interest · Principal · Repayment · Lump sum · Closing.
- [x] Exact cents in the monthly rows.
- [x] In daily mode, a Days column.

## Implementation
1. The API returns full rows for `actual` only. Add `scheduled_balance_cents` to `months`, so the chart can draw both lines without a second schedule.
2. Rate markers: `ReferenceLine` with the new rate as its label. Under 640 px keep the lines and drop the labels.
3. Reuse the wording already in `Results.tsx` for savings from extras and rate changes.
4. The stress table moves here, using today's balance (T110).

## Notes
Needs T101, T102, T124 and T126.
