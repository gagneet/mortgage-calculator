# T112: More cost lines, and real amounts by year or month

Status: todo · Priority: P2 · Type: Missing · Area: `backend/app/models/property.py` `AnnualCosts`, `backend/app/calculations/property.py`, `frontend/components/InputPanel.tsx`, `Results.tsx`

## What's wrong
There are five cost lines. Letting fees, tenant advertising, building and contents insurance, cleaning, gardening, pool, pest, accounting, legal and utilities all go into "Repairs and upkeep". Every cost starts growing in year 2 at one rate, and a year's real figure can't be entered.

## Acceptance tests (write first)
- [ ] Users can add named cost lines with amount, frequency and growth rate.
- [ ] Letting fee as weeks of rent, charged each time a tenant changes, with "new tenant every N years".
- [ ] Any line can have an actual amount for a tax year. Later years grow from it.
- [ ] A July to June month grid shows when bills fall due, with rent by payment date (some months have three fortnightly payments).
- [ ] Totals reconcile: sum of lines = `total_costs_cents`, tested.

## Implementation
1. Models:

```python
class CostLine(Strict):
    id: str = Field(pattern=r"^[a-z0-9_]{1,40}$")
    label: str = Field(min_length=1, max_length=60)
    amount_cents: Cents
    times_a_year: Literal[1, 2, 4, 12, 26, 52] = 1
    due_month: int = Field(7, ge=1, le=12)
    growth_rate: Optional[Growth] = None      # falls back to cost_growth_rate
    grows_from_year: int = Field(2, ge=2, le=40)
    actuals: dict[int, Cents] = {}            # tax year -> real amount
```

   `annual_costs` stays for old payloads and is converted to lines in the route.
2. The ledger (T124) puts each payment in the month it is due. Totals for a year don't change, only the timing.
3. An actual replaces that year, and later years grow from it.
4. Starter list, all $0 and hidden until added: letting fee, advertising, building insurance, contents insurance, cleaning, gardening, pool, pest inspection, legal, accounting, bank fees, utilities, postage, quantity surveyor.
5. Rent: `Income.rents: list[Rent]` with label, weekly amount and actuals. `paid: "weekly" | "fortnightly" | "monthly"` sets the timing. Fortnightly gives 27 payments in some years, so year totals then follow payments received.
6. UI: Costs section becomes a list with "Add a cost" (a searchable menu plus "Something else"). Each row opens for frequency, due month and growth.

## Notes
Also allow several rents (rooms or a granny flat) by reusing the same named-line component.
