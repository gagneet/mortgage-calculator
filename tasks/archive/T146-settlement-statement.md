# T146: Enter the settlement statement once and prove it adds up

Status: done · Priority: P2 · Type: UX · Area: `InputPanel.tsx`, `models/property.py` `Purchase`

## What's wrong
Buying costs are separate boxes with no check. Comparing a real settlement with the inputs found the certificate counted twice, registration counted twice and a platform fee hidden inside "adjustments". Together that overstated the cost by hundreds of dollars.

## Acceptance tests (write first)
- [x] A "From my settlement statement" form: price, deposit paid, rates, water and strata adjustments (each may be negative), certificate, platform fee, changes to the build, seller's allowance, and the balance due.
- [x] It fills the existing fields once: certificate and platform fee to `searches_cents`, the net of the adjustments to `adjustments_cents`, changes to `building_work_cents`, allowance to `rebate_cents`.
- [x] $600,000 price, $30,000 deposit, $900 net adjustments, $300 certificate, $10,000 changes and a $15,000 allowance gives a balance due of **$566,200**. Anything else shows the difference.
- [x] The deposit can be paid in parts, each with a date.
- [x] The contract date is asked for separately from settlement, with a note that off-the-plan contracts are often years earlier and that tax rules follow the contract date.

## Implementation
1. This is frontend only. Keep the raw lines in the saved property under `settlement`, so they can be edited again. The API ignores unknown fields only if they are removed first, so strip it in `lib/api.ts`.
2. Put the check in a pure function in `lib/` with a unit test.

## As built
A button fills the fields, so typing in the form never changes a cost by surprise. `adjustments_cents` can now be negative, for a seller who owed money.
