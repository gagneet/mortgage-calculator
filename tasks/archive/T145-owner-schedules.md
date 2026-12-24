# T145: Each owner's own depreciation report

Status: done · Priority: P2 · Type: Missing · Area: `models/property.py` `Tax` and `Owner`, `returns.py`, `TaxInputs.tsx`

## What's wrong
With joint owners, one schedule is split by share. Surveyors issue a report for each owner because the results differ: an item under $300 for an owner's share can be written off at once, so a 1% owner claims nearly everything in year one. Splitting one report gets both owners' early years wrong.

## Acceptance tests (write first)
- [x] `owners[].schedule`, optional. Owner A (99%) claims $3,700 and owner B (1%) claims $380 in the first year, so each owner's tax uses their own figure.
- [x] The property's total claim is the sum of the owners' schedules.
- [x] Without them, today's split by share is unchanged.
- [x] If only some owners have one, the page asks for the rest.

## Implementation
1. In `after_tax`, build `claims` for each owner, then sum them for the property's rows and the cost base.
2. The paste box in `TaxInputs` gets a tab for each owner. `parseDepreciation` is unchanged.

## As built
An owner without a report claims their share of the whole property's, and the page asks for the missing one. A sale still splits the cost base by share.
