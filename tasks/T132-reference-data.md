# T132: CPI, cash rate and typical growth as reference data

Status: done · Priority: P3 · Type: Missing · Area: new `backend/app/data/`, `routes/property.py`

As built: there is no `growth.json`. No city price series had a licence that clearly allows republishing it, so the growth field says that past growth is no forecast.

## What's wrong
The workbook holds CPI by quarter, the cash rate history and long-run growth by city, and uses them to set assumptions. On the site, assumptions are plain numbers with no source.

## Acceptance tests (write first)
- [x] `cash_rate.json`, `cpi.json` and `growth.json`, each with `source`, `checked` and rows.
- [x] Beside the inflation and growth fields: "Average over 10, 20 or 30 years", which fills the field.
- [x] The page shows the source and the date it was checked.
- [x] A test fails when `checked` is more than 13 months old, like the yearly tax update.

## Implementation
1. Get the figures from the RBA and ABS, not from the workbook: its table has no source.
2. Serve them inside `/options`. They are small and already cached with it.
3. City growth: check the licence before publishing. Many property indexes don't allow it. Leave it out if unsure.
4. ACT rents: the usual limit on increases is CPI for rents plus 10% of it. Link the ACT rule and offer "ACT limit" as a rent growth choice.

## Notes
Past growth isn't a forecast. Say so beside it. T108 uses the cash rate file.
