# T120: Export to Excel and CSV

Status: done · Priority: P2 · Type: Missing · Area: `frontend/lib/export.ts`, `Table.tsx`

## What's wrong
Results can't leave the page. The yearly, tax, selling and repayment tables are the ones people want in a spreadsheet or for an accountant.

## Acceptance tests (write first)
- [x] Each table has "Download CSV" with full cents, ISO dates and a header row.
- [x] One Excel file with inputs, yearly, tax, selling and repayment sheets.
- [x] Cells starting with =, +, - or @ in text fields are escaped.
- [x] A print style that opens every section and drops the sliders.

## Implementation
1. CSV: `lib/export.ts`, `toCsv(columns, rows)`. It uses the same column definitions as the table (T126), so the two can't drift apart. Raw values: dollars with two decimals, ISO dates, rates as decimals.
2. Escape quotes, commas and line breaks. Prefix text cells that start with `=`, `+`, `-` or `@` with `'`. Never do this to numbers, or negatives turn into text.
3. Add a UTF-8 byte order mark so Excel reads the dash in 2026-27 correctly.
4. Excel file: build on the server with `openpyxl` at `POST /api/property/export`, or in the browser with a small maintained library. The server is preferred: no download weight, and it already has the ledger. Import it inside the function so startup stays fast.
5. Print: `@media print` hides the inputs, opens `<details>`, and repeats table headers (`thead { display: table-header-group }`).

## Notes
No server work needed. Check the licence and audit status of any library before adding it.
