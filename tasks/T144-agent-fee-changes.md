# T144: Agent fees change when the agent does

Status: done · Priority: P2 · Type: Missing · Area: `models/property.py` `Income`, `property.py`

## What's wrong
One management rate covers all years, and the fee is the one cost that can't take a real amount. Changing agent changes the rate, and agents quote it before GST ("7% plus GST" is 7.7%).

## Acceptance tests (write first)
- [x] `management_changes: [{date, rate}]`. 7.8% then 7.7% from 1 April 2026 on $1,000 a month in 2025-26 gives 9 × $78 + 3 × $77 = **$933.00**.
- [x] `management_actuals: {2026: 93000}` replaces the year's total.
- [x] The rate box has "plus GST": typing 7 with it ticked shows 7.7%.
- [x] A lease renewal fee in weeks of rent, separate from the letting fee.

## Implementation
1. Work the fee out month by month in `analyse`, where it is now worked out per loan year.
2. Let `management` take actuals through `with_actuals`. It stays a reserved cost id.

## As built
A new rate starts with the first month of ownership that begins on or after its date. The renewal fee is charged in each year without a new tenant and shows with the letting fee.
