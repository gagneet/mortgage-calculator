# T103: ACT land tax for units uses the wrong method

Status: todo · Priority: P0 · Type: Bug · Area: `backend/app/calculations/property.py` `LAND_TAX`, `land_tax_cents`, `backend/app/routes/property.py`, `frontend/components/InputPanel.tsx`

## What's wrong
For ACT units, the variable charge is worked out on the whole block's average unimproved value (AUV) and then multiplied by the unit entitlement. The app applies the scale to the lot's own share, and the hint says to enter that share. A small share falls in the 0.54% band when the block is in the 1.26% band, so tax is understated.

Source: https://www.revenue.act.gov.au/rates-and-property-charges/land-tax/how-land-tax-is-calculated

## Acceptance tests (write first)
- [ ] `property.block_value_cents` and `property.unit_entitlement` (0 to 1), both optional and only used together.
- [ ] ACT, block AUV $5,000,000, entitlement 1%: $1,778 + 1% of $60,900 = $2,387.00. Today, entering the $50,000 share gives $2,048.00.
- [ ] ACT house on its own title: unchanged.
- [ ] UI: for an ACT townhouse, villa, apartment or unit, ask for "Block value (AUV)" and "Unit entitlement %" from the rates notice. Remove the "use your lot's share" hint for the ACT.
- [ ] Without those two figures, the estimate says it is rough.

## Implementation
1. `property.py`, `LAND_TAX["ACT"]`: add `"fixed": 1778`.
2. Extend the owner function; don't write a second one (`canonical_owners.yaml` names it):

```python
def land_tax_cents(state, land_value_cents, entitlement=1.0):
    ...existing band loop gives `tax`...
    fixed = LAND_TAX[state].get("fixed", 0) * 100
    return round(fixed + (tax - fixed) * entitlement) if tax else 0
```

   With `entitlement=1` nothing changes. Checked: $5,000,000 at 1% gives $2,387.00.
3. `models/property.py`, `Property`: `block_value_cents: Optional[Cents]`, `unit_entitlement: Optional[float] = Field(None, gt=0, le=1)`, and a validator that they come together and only with a strata dwelling in the ACT.
4. `routes/property.py`: when present, pass the block value and entitlement to `analyse` and to `land_tax_estimate_cents`. In `analyse`, grow the block value, then apply the entitlement.
5. `InputPanel.tsx`, Land tax: for the ACT and any dwelling except a house, show the two fields with the hint "Both are on your rates notice". Entitlement needs four decimals of a percent, so give `NumberField` a `decimals` prop (its parser stops at two).

## Notes
The page says the variable charge is multiplied by the entitlement. It doesn't say outright that the fixed charge isn't, so confirm that against a current land tax notice. Check separately whether other states assess strata lots on the lot's share before changing them.
