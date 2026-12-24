# T128: Income and costs by month

Status: todo · Priority: P2 · Type: Report · Area: new `components/reports/MonthReport.tsx`

## What's wrong
The workbook has a sheet for each year: rent and 24 cost lines across July to June, with totals, averages and profit. It shows which months need cash. The site has nothing by month.

## Acceptance tests (write first)
- [ ] For a chosen tax year: rows are rent and cost lines, columns are July to June, then Total and Average.
- [ ] Bills appear in the month they are due. Fortnightly rent shows three payments in some months.
- [ ] Row totals and column totals both add to the year's total, tested.
- [ ] Lines that are zero all year are hidden, with "Show 14 empty lines".
- [ ] Under 768 px it turns around: one month at a time as a list, with previous and next.
- [ ] A 30-year version has years across the top, 5 at a time.

## Implementation
1. Slice `months` by tax year. Transpose in `lib/months.ts`, which gets unit tests.
2. Average is over months owned, not always 12.
3. Bar chart above the table: rent against money out for each month, and a line at zero for the net.
4. Tapping a cell with an actual (T112) opens the edit field for that line and year.
5. The 30-year version is the same component with years as columns. Page by 5 years; don't render 30 columns.

## Notes
Needs T112 for due months, T124 and T126. The workbook's version stops at year 7, so there is no reference beyond that.
