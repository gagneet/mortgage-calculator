# T110: Show today, not only year one

Status: todo · Priority: P1 · Type: Bug · Area: `frontend/app/page.tsx`, `RentLedger.tsx`, `Returns.tsx`, `backend/app/calculations/property.py` (stress)

## What's wrong
For a loan that started in the past, the headline is still loan year 1. "If rates rise" uses the original balance and original rate and labels it "now", ignoring rate changes and repayments since. "After tax" picks `rows[1]` as the first full tax year, but a loan starting in July already has 12 months in `rows[0]`, so it skips a year.

## Acceptance tests (write first)
- [ ] With a start date in the past, the headline uses the current loan year and names it. A switch shows any other year.
- [ ] Stress rows use the latest rate that applies today, today's balance and the remaining term.
- [ ] Loan starting 4 July: "After tax" shows the first tax year. Starting 4 August: the second. Pick the first row with 12 months.
- [ ] "Sell at the end of" doesn't default to a year that has already ended.
- [ ] For a new purchase starting today, the page is unchanged.

## Implementation
1. `AnalysisRequest.as_of: Optional[Date]`, default `date.today()` in the route, never inside the engine.
2. `property.py`: `current = row for the last repayment before as_of`, or the first row. Stress uses `current` balance, the rate in force and the months left. Return `as_of: {loan_year, tax_year, balance_cents, annual_rate}`.
3. Bug in `Returns.tsx`: `rows[Math.min(1, rows.length - 1)]` becomes `rows.find((r) => r.months === 12 && r.tax_year >= asOf.tax_year) ?? rows[0]`.
4. `RentLedger` takes the chosen year. Its text says "in the first year", so make that the year's name.
5. `Returns.tsx`: `useState(10)` for the selling year becomes ten years after the current tax year.
6. Year picker: one shared component, used by the Overview, Costs and Tax views, with previous and next buttons.

## Notes
The test must inject today's date rather than read the clock.
