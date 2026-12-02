# T028 — First Home Guarantee (5% Deposit Scheme)

Status: todo · Priority: P0 · Research §3 · Related: T015 (state FHB duty concessions)

## Problem
Since 1 Oct 2025 the 5% Deposit Scheme has unlimited places and no income cap, with price caps by area (e.g. Sydney $1.5M). An eligible first home buyer pays **no LMI** at up to 95% LVR. Today the app charges them LMI.

## Acceptance tests (write first)
- [ ] `firstHomeGuarantee({ price, state, region, depositRatio })` returns eligible true/false and the price cap used, from a dated cap table.
- [ ] When the buyer is eligible: LMI = 0, a note names the scheme, and the caps carry an "as at" date in the UI.
- [ ] A price above the cap is not eligible and shows the reason.
