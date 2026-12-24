# T111: Real valuations and growth that varies

Status: todo · Priority: P2 · Type: Missing · Area: `backend/app/calculations/property.py`, `backend/app/calculations/returns.py` `value_after`, `backend/app/models/property.py`

## What's wrong
One growth rate applies from the purchase price. A known valuation below the purchase price, or a growth cycle, can't be entered. Because growth compounds, a wrong starting value changes every later sale result.

## Acceptance tests (write first)
- [ ] `property.valuations: [{date, value_cents}]`: the path passes through each one, then grows at the long-run rate. Bought at $500,000 on 1 July 2026, valued at $450,000 on 1 July 2027, 3% growth: $463,500 on 1 July 2028.
- [ ] Optional growth by year, overriding the rate for those years.
- [ ] Low, expected and high growth lines on the equity chart.
- [ ] `analyse` and `after_tax` share one value function, so the two tables always agree.
- [ ] The value on 1 July 2027 used for the capital gains split comes from the same function.

## Implementation
1. New `backend/app/calculations/value.py`, one owner in `canonical_owners.yaml`:

```python
def value_path(price_cents, bought, valuations, growth_rate, growth_by_year) -> Callable[[date], float]:
    """Between two known values, grow at the constant rate that joins them. After the last, use the given rates."""
```

2. Replace the formula in `analyse` and `value_after` in `returns.py` with it. `middle` (1 July 2027) must call it with that exact date.
3. Land tax estimates grow with `growth_rate` today. Leave that alone: assessed land value isn't market value.
4. Models: `valuations` maximum 50, dates after settlement, no repeats. `growth_by_year: dict[int, Growth]`.
5. UI, Assumptions: "Known values" editable table, plus a growth choice: "Same every year", "Low, expected, high" or "Year by year".
6. Low and high run the analysis three times. At about 17 ms each that is fine; send them as one request.

## Notes
The value formula is written twice today.
