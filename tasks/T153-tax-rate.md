# T153: A tax rate instead of an income

**Status:** in-progress · **Priority:** P1 · **Type:** Missing

The Tax section asked for taxable income. `tax_rate` on `Tax` and `Owner` now stands in for it, chosen by income band or typed.

- Income still works, and is the better choice when a loss crosses two bands.
- New properties start at 32%. Saved ones keep the income they have (`tax_rate: null`).
- On a sale, the gain is taxed at the rate, and growth after 1 July 2027 at 30% or more before Medicare.

Tests: `check_tax_rate()` in `tests/test_ledger.py`.
