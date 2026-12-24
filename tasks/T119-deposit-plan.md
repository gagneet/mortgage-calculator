# T119: Savings plan towards settlement

Status: todo · Priority: P3 · Type: Missing · Area: new small page

## What's wrong
There is no view of whether the deposit will be ready by settlement.

## Acceptance tests (write first)
- [ ] Enter current savings, equity to be released, monthly saving, savings rate and settlement date.
- [ ] Shows the balance at settlement, the shortfall against cash needed, and the monthly amount that closes it.
- [ ] Handles staged payments, such as 5% on exchange and the rest at settlement.
- [ ] Several purchases in date order can draw on the same savings.

## Implementation
1. Pure frontend maths in `lib/savings.ts`: monthly compounding, integer cents, tested with Vitest (T105).
2. `needed` comes from `cash_needed_cents` of the chosen scenario. Staged payments are `{date, amount_cents, label}`; the last is the remainder.
3. Several purchases: sort all payments by date and run one balance through them. The first date it goes below zero is the shortfall date.
4. Monthly amount to close the gap: solve directly from the annuity formula, then round up to a dollar.
5. Chart: savings line with payment markers. Table below with the same figures.

## Notes
Needs T105.
