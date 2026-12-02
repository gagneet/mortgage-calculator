# T006 — No financial disclaimer in the UI

Status: todo · Priority: P0 · Area: `src/App.js`

## Problem
The README has a "not financial advice / estimates only" disclaimer, but the rendered app has none. A tool that gives Australian credit estimates should show general-information wording in the app itself (see ASIC RG 36 and RG 234 for the expectations around calculators).

## Acceptance tests (write first)
- [ ] `render(<App />)` shows text matching `/general information only/i` and `/not financial advice/i`.
- [ ] The disclaimer says stamp duty and LMI are estimates and gives the "rules as at" date (from T003, once it is done).
- [ ] The disclaimer stays visible when every feature toggle is off (`App.toggles.test.js`).

## Notes
A `<footer>` with plain text is enough. Get the wording reviewed before production.
