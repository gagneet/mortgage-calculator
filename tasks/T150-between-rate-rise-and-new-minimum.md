# T150: The weeks between a rate rise and the lender's new minimum

**Status:** in-progress · **Priority:** P1 · **Type:** Bug

A lender can take one to three months to change the minimum after a rate rise. When a repayment falls in between:

1. No warning showed. `_minimum_warning()` compared the new minimum with itself, because the estimate moves at the first
   repayment after the rise. It now compares with what was really paid in the last statement month.
2. With the lender's current minimum entered, "keep paying the same" still jumped to the estimate. It now holds what was
   really paid.
3. A lender's minimum too low to clear the loan ran to the end and left one large last repayment. One more than 1% too
   low now lasts one repayment, then the worked out minimum takes over.

Tests: `check_warning()` in `tests/test_ledger.py`.
