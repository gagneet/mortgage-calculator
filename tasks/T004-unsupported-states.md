# T004 — SA/WA/TAS/ACT/NT silently use NSW rules

Status: todo · Priority: P1 · Area: `src/utils/mortgage.js:48`, `src/App.js` (`states`), `CLAUDE.md`

## Problem
`estimateStampDuty` falls back to NSW rules for any unknown state (`?? STATE_STAMP_DUTY_RULES.NSW`). `estimateStampDuty(500000,'SA')` returns $17,029 (NSW duty).
CLAUDE.md says "no stamp duty for other states". The code and the docs disagree, and both are wrong.

## Acceptance tests (write first)
- [ ] Choose one approach and test it:
  - **A (preferred):** add tier tables for SA, WA, TAS, ACT and NT, and test one known value per state, taken from that state's revenue office calculator; or
  - **B:** for an unsupported state, `estimateStampDuty` returns `null`, and the UI shows "Stamp duty estimate not available for <STATE>" instead of $0 or the NSW figure.
- [ ] Replace the test at `mortgage.test.js:134` ("unknown state falls back to NSW rules"). It locks in the bug.
- [ ] The state dropdown and `getValidationErrors` read from the same list as the rules table (one source of truth).

## Notes
ACT uses income-tested owner-occupier rates. Model only the general rate and say so in the UI.
