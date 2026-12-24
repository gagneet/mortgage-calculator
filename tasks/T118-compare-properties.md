# T118: Compare properties and deposits side by side

Status: done · Priority: P2 · Type: Missing · Area: `frontend/app`, uses the existing `/analyse`

## What's wrong
One property at a time. Buyers compare several, and the same one at different deposits, such as 20% principal and interest against 12% interest-only.

## Acceptance tests (write first)
- [x] Pick two to four saved scenarios and see cash to buy, weekly cost before and after tax, yields, and profit at one chosen year.
- [x] "Duplicate and change the deposit" in one step.
- [x] Differences from the first column are shown.
- [x] Works at 375 px wide.

## Implementation
1. No new calculation. `Promise.all` of `/analyse` for each chosen scenario. Four take about 70 ms of server time.
2. `components/Compare.tsx`: columns are scenarios, rows are measures. A selling year picker applies to every column.
3. Row groups: Cash to buy · Weekly cost before and after tax · Yields · Loan · If you sell.
4. "Show differences" replaces columns 2 onwards with the change from the first. Mark better and worse with words or an arrow as well as colour.
5. Under 768 px: one measure per card, with a line for each scenario. Don't scroll a wide table sideways.

## Notes
Needs T105. Interest-only columns need T114.
