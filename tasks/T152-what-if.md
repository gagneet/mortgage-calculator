# T152: Facts on one side, guesses on the other

**Status:** in-progress · **Priority:** P1 · **Type:** Missing

Trying a future rate meant changing the saved property, and nothing showed what extra payments had already done.

- **Loan view, "If nothing changes from today":** `standing()` in `payoff.py` takes today's balance, rate and payment. It says when
  that payment clears the loan, what is needed to finish on time, and what extra payments have saved. It isn't shown for split loans or
  interest-only periods.
- **What if view:** `withTrial()` adds rate changes, a payment and a lump sum to a copy, and `POST /analyse` runs it. The saved
  property is never changed.
- **`Loan.pay_changes`:** what the owner chooses to pay from a date, never less than the minimum.
- **Home loan comparison:** the saving on each extra $1,000 here after tax, against a home loan's.
- The first rent and rate boxes say what the rent and rate are now.

Tests: `check_standing()`, `check_finish_in()`, and "what if" in `lib/lib.test.ts`. `standing()` was also compared with a real lender's own
estimate of the time left, and agreed to the month.
