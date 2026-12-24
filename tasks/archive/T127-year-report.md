# T127: Year by year report

Status: done · Priority: P1 · Type: Report · Area: new `components/reports/YearReport.tsx`

## What's wrong
This is the workbook's main table: one row a year with loan, rent, every cost, tax effect, cash in and out, and value. The site splits it across two tables with different years (loan years and tax years), so they can't be read together.

## Acceptance tests (write first)
- [x] One row per tax year, with the columns listed under "Year by year" in DESIGN.md.
- [x] Opening a year shows its cost lines and its 12 months.
- [x] Closing balance + principal + lump sums = opening balance, tested for every year.
- [x] Cash after tax = rent - costs - interest - principal - lump sums - tax, tested.
- [x] Totals row: rent, costs, interest, principal, tax and cash. Balance and value show the last year.
- [x] The old loan-year table is removed. "Break-even year" uses tax years too.

## Implementation
1. Data: `tax_years` with the new T124 fields. No sums in the browser except the totals row.
2. First view: Year · Rent · Costs · Interest · Principal · Tax · Cash after tax · Loan balance.
3. Groups to switch on: Costs in full, Loan detail (rate at year end, lump sums), Tax detail, Position (value, equity, total so far).
4. Part years say how many months ("2023-24, 1 month").
5. A line marks today between past and future years. With T107, past years use actuals and say "Actual".
6. Place it in the Overview under the chart, closed, with "See every year".

## Notes
Needs T124 and T126.
