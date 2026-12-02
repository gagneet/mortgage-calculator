# T015 — No first-home-buyer concessions or foreign surcharge

Status: todo · Priority: P2 · Area: `src/utils/mortgage.js`, `src/App.js`

## Problem
Upfront costs ignore the largest real-world variables: first-home-buyer exemptions and concessions (NSW FHBAS, VIC FHB, QLD first-home concession), the VIC PPR concession, and the foreign purchaser surcharge (NSW 9%, VIC 8%, QLD 8%).

## Acceptance tests (write first)
- [ ] `estimateStampDuty(value, state, { firstHomeBuyer: true })` returns 0 below each state's exemption threshold and a concessional amount in the phase-out band. Test one value in each band for each supported state.
- [ ] `{ foreignPurchaser: true }` adds the surcharge × value.
- [ ] UI: "First home buyer" and "Foreign purchaser" checkboxes; the stamp duty line shows which concession was applied.

## Dependencies
Do T001–T004 first, so the base schedules are right before concessions are layered on top.
