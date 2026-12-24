# T149: What to pay to finish the loan in X years

**Status:** in-progress · **Priority:** P1 · **Type:** Missing

The Loan view said when the loan finishes, but not what it takes to finish by a chosen time.

- `calculations/payoff.py`: `finish_in()` returns one row for each whole number of years sooner than the time left:
  the level monthly payment, the extra over today's, the interest from now and the interest saved.
- Counted from the next repayment, on the balance after the last one. It uses rate changes already entered, planned lump
  sums, the offset and daily interest. Each part of a split loan finishes by the same date.
- `components/views/FinishIn.tsx`, on the What if view (T152).
- Tests: `check_finish_in()` compares it with the annuity formula and pays the amount through `amortise()`.

Not covered: the after-tax saving, and weekly or fortnightly amounts.
