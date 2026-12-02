# T024 — Rate as cash rate + lender margin

Status: todo · Priority: P1 · Area: `src/App.js` · Research §1

## Problem
Users enter one rate. AU variable rates move with the RBA cash rate (4.85% at 3 Nov 2026). India's EBLR = repo + spread. Splitting the rate makes stress tests intuitive ("what if the cash rate rises 1%?").

## Acceptance tests (write first)
- [ ] Optional "Build my rate from the cash rate" toggle: cash rate (editable, with an "as at" date) + margin = rate used. Off by default; the plain rate input stays.
- [ ] Changing the cash rate with the toggle on changes the repayment. With the toggle off, nothing changes.
- [ ] Constant `CASH_RATE = { value: 4.85, asAt: '2026-11-03', source: 'RBA' }` lives in one place.
