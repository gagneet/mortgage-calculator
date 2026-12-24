# T139: Land tax needs each year's own amount

Status: done · Priority: P1 · Type: Missing · Area: `backend/app/calculations/property.py` `LAND_TAX`, `models/property.py` `LandTax`

## What's wrong
Every other cost takes real amounts by tax year. Land tax takes one figure, which is then grown both ways. Past years are also estimated with the 2026-27 scale.

For the ACT the fixed charge is most of the bill for a unit and it rises about 5% a year: $1,612 (2024-25), $1,693 (2025-26), $1,778 (2026-27). The marginal rates didn't change over those years. The app holds the fixed charge still for the whole forecast.

## Acceptance tests (write first)
- [x] `land_tax.actuals: {2025: 200000}` is used for that tax year, with the T136 rules after it.
- [x] ACT unit, block value $5,000,000, entitlement 1%: 2024-25 is $1,612 + $609 = **$2,221.00** and 2026-27 is $1,778 + $609 = **$2,387.00**.
- [x] The fixed charge grows by `cost_growth_rate` after the last published year.
- [x] One quarter: annual amount × days in the quarter ÷ 365. $2,387.00 for 92 days is $601.65. Show it, because owners receive quarterly notices.
- [x] A state without older scales uses its oldest one and says so.

## Implementation
1. Key the ACT scale by the year it starts: `LAND_TAX["ACT"]["fixed_by_year"] = {2024: 1612, 2025: 1693, 2026: 1778}`. Pass the tax year to `land_tax_cents`, which stays the only owner.
2. Add `actuals` to `LandTax` and apply `with_actuals`.
3. In the land tax input, offer "This is one quarter" and convert it to a year.
4. Sources: https://www.revenue.act.gov.au/rates-and-property-charges/land-tax/how-land-tax-is-calculated and the yearly land tax determination on legislation.act.gov.au (explanatory statements db_74754 for 2026-27 and db_72945 for 2025-26).

## Notes
This closes the open question in T103. A real 2026-27 quarterly payment equals (fixed charge + entitlement × variable charge) × 92 ÷ 365 to the cent, so the fixed charge is not multiplied by the entitlement.

## As built
Real amounts are entered on the Costs view, like every other line. The scale's first tax year is `first_year` in `LAND_TAX`, and the page says when earlier years use it. This settles T103's open question: the fixed charge isn't multiplied by the entitlement.
