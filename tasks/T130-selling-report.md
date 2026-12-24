# T130: Selling report

Status: done · Priority: P2 · Type: Report · Area: `Returns.tsx`

## What's wrong
The site's selling table is more complete than the workbook's, but it has 12 columns in one row and misses two figures the workbook shows: total cost of holding, and total interest paid by that year.

## Acceptance tests (write first)
- [x] Uses `ReportTable`. First view: Sold in · Sale price · Loan repaid · Tax · Cash in hand · Profit · Return a year · Against savings.
- [x] Adds "Cash put in so far" (already in the API) and "Interest paid so far".
- [x] Opening a year shows the same breakdown as "How the profit is worked out".
- [x] The slider, the table and the chart share one chosen year.
- [x] Years already ended are marked and not offered as the default.

## Implementation
1. Lift `chosen` out of `Returns` so the chart and table can set it. Clicking a bar or a row selects that year.
2. `Lines` becomes the row detail. Keep it above the table for the chosen year too.
3. Interest so far: running total from `tax_years[].deductions.interest_cents`.
4. Explain "Against savings" beside its heading: the same money, on the same dates, in a savings account after tax.

## Notes
Needs T110 and T126.
