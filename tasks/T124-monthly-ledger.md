# T124: One monthly ledger behind every report

Status: todo · Priority: P0 · Type: Foundation · Area: new `backend/app/calculations/ledger.py`, `property.py`, `returns.py`

## What's wrong
The page can't show the workbook's yearly or monthly reports, because the figures don't exist. `analyse` works in loan years. `after_tax` spreads those evenly over months, regroups by tax year and returns running costs as one total. So a tax year has no strata, rates, principal or closing balance, and there is no month view at all.

## Acceptance tests (write first)
- [ ] `ledger.py` holds one row a month: date, tax year, loan year, rent, each cost line, interest, principal, lump sum, closing balance, value. Money is `int64` cents.
- [ ] Loan years, tax years and months are all sums of the same rows. Tested: they add to the same total, to the cent.
- [ ] Splitting a yearly amount over months never loses a cent.
- [ ] `years` and `tax_years` match today's results within 1 cent. `tax_years` gains `costs`, `principal_cents`, `lump_sum_cents`, `loan_balance_cents` and `property_value_cents`.
- [ ] The response has a `months` object of arrays, which replaces `schedule`. Compressed size stays under 25 KB for a 30-year loan.

## Implementation
1. Two helpers, both proven:

```python
def spread(total_cents: int, parts: int) -> np.ndarray:
    """Split whole cents over months so they add back exactly."""
    return np.diff(np.array([round(total_cents * k / parts) for k in range(parts + 1)], dtype=np.int64))

def total_by(keys: np.ndarray, values: np.ndarray) -> dict[int, int]:
    """Sum monthly cents by tax year or loan year."""
    names, at = np.unique(keys, return_inverse=True)
    out = np.zeros(len(names), dtype=np.int64)
    np.add.at(out, at, values)
    return dict(zip(names.tolist(), out.tolist()))
```

2. `@dataclass(frozen=True) class Ledger` with the arrays, plus `costs: dict[str, np.ndarray]`.
3. `analyse` keeps its yearly maths, then builds the ledger. `after_tax` takes `ledger` in place of `years`, `schedule` and `term_months`, and drops its own `np.full` spreading.
4. Arrive at the new shape in two commits: add `months` and the new `tax_years` fields, move the page over, then remove `schedule`.
5. `months` is arrays, not a list of objects: `{date: [...], rent_cents: [...], costs: {strata_cents: [...]}}`. Convert with `.tolist()`; numpy integers don't serialise.
6. `lib/api.ts`: `Months` type, and `rowsOf(months)` for tables.
7. Add `ledger` to `canonical_owners.yaml`.

## Notes
Do this first: T125 to T130 depend on it. Checked on a 30-year case: full tax years match to the cent, and part years within 1 cent. Loan and cost columns together are about 9 KB compressed, the same as `schedule` alone today.
