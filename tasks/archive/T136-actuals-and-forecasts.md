# T136: A real amount of $0 wipes out every later year

Status: done · Priority: P0 · Type: Bug · Area: `backend/app/calculations/ledger.py` `with_actuals`, `models/property.py`, `CostInputs.tsx`

## What's wrong
`with_actuals` multiplies every later year by actual ÷ planned. Three things go wrong:

- **$0** makes all later years $0. Rent of $0 for a part year before the first tenant pays wipes out 30 years of rent.
- **One-off amounts** become permanent. A year with a special levy or a big repair raises every later year.
- **Part years** set the level. One month of ownership with a yearly bill in it scales the forecast by 12.

## Acceptance tests (write first)
- [x] Rent $500 a week, no growth, `actuals: {2025: 0}`: tax years 2024 to 2027 give $2,166.67, $0, **$26,000, $26,000**. Today the last two are $0.
- [x] Water planned at $1,200, `actuals: {2025: 300000}`: with `forecast: "planned"` 2026 is $1,200. With `forecast: "actual"` it is $3,000.
- [x] An actual for a tax year with fewer than 12 months of ownership never changes later years.
- [x] An actual for a tax year that hasn't ended doesn't change later years unless the user says so.
- [x] The default is `"actual"`. A saved property without the new field gives today's result, except for the $0, part-year and unfinished-year cases. Water planned at $1,200 with a one-off $3,000 in 2025 still gives $3,000 for 2026 until the user changes it.
- [x] When a real amount is more than 1.5 times the plan and the line uses `"actual"`, the page asks "Was this a one-off?" and offers `"planned"`. It never switches by itself.

## Implementation
1. `CostLine` and `Income`: add `forecast: Literal["actual", "planned"] = "actual"`. Regenerate the TypeScript type and the default.
2. In `with_actuals`:

```python
if before and amount and carry and int(here.sum()) == 12:
    later = tax_years > year
    out[later] = np.rint(out[later] * (amount / before)).astype(np.int64)
```

   The `amount` and 12-month checks were tried on a copy and the existing tests passed. `carry` is `forecast == "actual"`.
3. On screen, beside the real amounts: "Use the latest real amount for later years" (on by default) and a preview of next year's figure, so the effect is visible.

## Notes
Why the default stays `"actual"`: for most lines, such as rates, insurance and rent, the latest real bill is the best guess for next year, and changing the default would silently move every saved forecast. Special levies belong in their own line, or in a bill marked one-off once T140 is built.

## As built
"Unless the user says so" needed a third value, `forecast: "actual_unfinished"`, with its own checkbox. It shows only for a year that hasn't ended.
