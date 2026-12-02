# T012 — Fortnightly "saves interest" claim is false for true fortnightly amortisation

Status: done (2026-12-02) · Priority: P1 · Area: `src/utils/mortgage.js`, `CLAUDE.md`, `README.md`

## Problem
The code amortises fortnightly loans on their own schedule (26 periods a year at rate/26). That gives the same yearly cash as monthly and almost the same total interest.
The well-known AU saving comes from **accelerated** fortnightly repayments, where you pay half the monthly amount every fortnight. That adds up to 13 monthly payments a year.
CLAUDE.md states "Fortnightly repayments save interest vs. monthly because extra repayments are made each year". The code does not do this.

## Acceptance tests (write first)
- [x] `calculateAmortization({ ..., frequency:'fortnightly', accelerated:true })` uses a repayment equal to `monthlyRepayment / 2`.
- [x] Accelerated fortnightly on $600k at 6% over 30 years finishes about 5 years early and pays less interest than monthly. Assert the direction and a loose bound; the exact figures are not the point.
- [x] Non-accelerated behaviour is unchanged (existing tests still pass).
- [x] UI: a checkbox "Pay half the monthly amount each fortnight (accelerated)" appears when the frequency is fortnightly or weekly.

## Docs
Fix the CLAUDE.md and README wording in the same change.

## Outcome
`calculateAmortization({ accelerated: true })` pays monthly/2 each fortnight or monthly/4 each week. With daily-reducing interest, a $600k loan at 6% over 30 years finishes in about 24.5 years. The UI checkbox appears for fortnightly and weekly. The CLAUDE.md wording was corrected.
