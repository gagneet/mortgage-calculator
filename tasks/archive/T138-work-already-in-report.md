# T138: Building work is claimed twice when a depreciation report is entered

Status: done · Priority: P1 · Type: Bug · Area: `backend/app/calculations/returns.py`, `models/property.py`, `InputPanel.tsx`

## What's wrong
A quantity surveyor's report for a new apartment usually includes the owner's changes made before settlement. With a schedule entered, `after_tax` still adds 2.5% a year on `building_work_cents`. The same can happen with removable items. Leaving the work out avoids the double claim but then understates cash needed and the cost base.

## Acceptance tests (write first)
- [x] Schedule with a building part of $8,000 a year and $20,000 of building work marked as included: building claim is **$8,000**. Today it is $8,500.
- [x] Cash to buy and the cost base still include the $20,000.
- [x] Work not in the report is still claimed at 2.5%.
- [x] Removable items have the same choice.

## Implementation
1. `Purchase`: `building_work_in_report: bool = False` and `removable_items_in_report: bool = False`.
2. In `after_tax`, claim the 2.5% and the item depreciation only when there is no schedule or the flag is false. The cost base line doesn't change.
3. Show each checkbox only when a schedule has been entered, next to the amount: "Already in the depreciation report".
