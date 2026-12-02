# T023 — Charts that show cost, not just balance

Status: todo · Priority: P0 · Area: `src/App.js`, `src/modules/property-monte-carlo/MonteCarloPanel.js` · Research: docs/research/2026-12-market-research.md §4

## Problem
The only chart is balance over time, with a raw period number on the x-axis (see also T009). It shows when the loan is paid off, not what it costs. The research ranks principal vs interest per year as the most useful view for borrowers.

## Acceptance tests (write first)
- [ ] Pure helper `toYearlyBreakdown(schedule, frequency)` returns `{ year, principal, interest, balance }[]`. Principal summed over the years equals the loan; interest summed equals `totalInterest` (within cents).
- [ ] Stacked bar chart "Where your repayments go each year", with a legend and a table view toggle.
- [ ] Strategy overlay: baseline vs current scenario balance lines, each directly labelled with its payoff year and the interest saved.
- [ ] Headline row leads with three numbers: repayment, total interest, payoff date.
- [ ] Monte Carlo: equity (value − loan) band on its own chart instead of mixing value and loan lines.

## Notes
Run the dataviz palette validator for any new series colours. Keep the existing blue `#2563eb` and orange `#ea580c`.
