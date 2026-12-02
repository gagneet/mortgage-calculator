# T013 — No rate-change or stress-test scenarios

Status: todo · Priority: P2 · Area: `src/utils/mortgage.js`, `src/App.js`

## Problem
The package is described as a "Variable Mortgage Calculator", but the engine assumes one fixed rate for the whole term. Borrowers want to know what happens if rates rise by 1–3%, and APRA's serviceability buffer (+3%) is the standard stress test.

## Acceptance tests (write first)
- [ ] `calculateAmortization({ ..., rateChanges: [{ fromPeriod: 25, annualRate: 7.1 }] })` recalculates the repayment from that period over the remaining term.
- [ ] With an empty `rateChanges`, results are identical to the current results (regression).
- [ ] A helper `stressTest(inputs, +3)` returns the repayment at rate + 3% (serviceability figure).
- [ ] UI shows "Repayment if rates rise 3%: $X".

## Notes
Start with the stress-test number only (one line in the UI). Add the full rate-change timeline only if it is asked for.
