# T109: Enter a quantity surveyor's schedule year by year

Status: done · Priority: P1 · Type: Missing · Area: `backend/app/calculations/returns.py`, `backend/app/models/property.py` `Tax`, `frontend/components/InputPanel.tsx`

## What's wrong
The app estimates building claims at 2.5% and all fixtures with one average life. A quantity surveyor's report gives the exact claim for each tax year under both methods, and that is what goes on the tax return.

## Acceptance tests (write first)
- [x] `tax.schedule: [{tax_year, diminishing_cents, prime_cents}]`. When present, it replaces the building and fixtures estimate.
- [x] The chosen method picks the column. The method can't change part-way through.
- [x] Paste two or three columns from a spreadsheet, with a preview.
- [x] Building and fixtures parts are optional. Without them, the sale calculation says how it split the claim, because the parts are treated differently on sale.
- [x] Years outside the schedule claim nothing.

## Implementation
1. `Tax.schedule: list[DepreciationYear]`, maximum 60, with `tax_year`, `diminishing_cents`, `prime_cents` and optional `building_cents`. Reject repeated years.
2. `returns.py`: before the loop, build `claims[name] = (building, fixtures)`:
   - with a schedule: the chosen column, split by `building_cents` when given, otherwise all treated as building
   - without: the current calculation
   Replace the `building` and `fixtures[index]` uses in the loop with it. Furnishings keep their own calculation, with a hint not to enter items the report already covers.
3. `claimed_old` and `claimed_new` use the same values, so the sale cost base stays right.
4. UI: "Depreciation" becomes a choice: "Estimate" or "From my report". The second opens a table with a paste box. Accept tab or comma, `$`, thousands separators, and years written as `2024-25`, `FY25` or `1-Jul-24 to 30-Jun-25`.
5. Show the total under each column so it can be checked against the report's total.

## Notes
Until then, users can enter building cost as the final-years claim divided by 2.5%, and fixtures as the report's total less that.
