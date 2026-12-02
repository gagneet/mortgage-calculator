# T027 — Amortisation table and CSV download

Status: todo · Priority: P1 · Research §3 (must-have in every market)

## Acceptance tests (write first)
- [ ] A yearly table (year, repayments, interest, principal, closing balance) appears behind a "Show table" toggle. It doubles as the chart's accessible table view.
- [ ] "Download CSV" produces per-period rows from `summary.schedule`. Use a `Blob` and `URL.createObjectURL`; no library. Test the CSV string builder as a pure function.
