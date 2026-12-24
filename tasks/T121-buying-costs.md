# T121: Missing buying costs, improvements and borrowed insurance

Status: todo · Priority: P1 · Type: Missing · Area: `backend/app/models/property.py` `Purchase`, `backend/app/calculations/returns.py`, `frontend/components/InputPanel.tsx`

## What's wrong
There is nowhere for certificates and searches, settlement adjustments (rates, water and strata paid in advance) or improvements before the first tenant. Improvements entered as "Furnishings" are claimed over 10 years, though structural work is claimed at 2.5% a year. Lenders mortgage insurance added to the loan needs two matching edits, and the page can't check them.

## Acceptance tests (write first)
- [ ] Fields for searches and certificates, settlement adjustments, and improvements split into building work and removable items.
- [ ] Adjustments are deducted as running costs. Building work is claimed at 2.5% and added to the cost base.
- [ ] "The lender added this to my loan" checkbox: enter the base loan, and the app adds the insurance. The page shows loan to value with and without it.
- [ ] Cash to buy = price + all costs - rebate - total borrowed, tested with insurance borrowed and not borrowed.
- [ ] The hint on the title transfer fee doesn't show the ACT amount for other states.

## Implementation
1. `Purchase`: `searches_cents`, `adjustments_cents`, `building_work_cents`, `removable_items_cents`. `Loan.fees_borrowed: bool = False`.
2. `returns.py`:
   - `upfront` gains the four lines. When fees are borrowed, `deposit = price - (loan - borrowed fees)`
   - adjustments: deduct in the first tax year
   - building work: added to `construction` for 40 years from settlement (a separate start from the original building), and to the cost base
   - removable items: depreciated with furnishings
   - searches: cost base
3. `after_tax` receives `**bought.model_dump(...)`, so each new field needs a matching argument or every request fails.
4. The engine borrows `amount + borrowed fees`. Return `lvr` on the base loan and `lvr_with_fees`.
5. UI, Buying costs: group as Government, Legal and checks, Lender, Getting it ready to rent. Checkbox "The lender added the insurance to my loan".
6. `BUYING_FIELDS`: the ACT hint shows only when the state is ACT.

## Notes
Confirm the tax treatment of each new line with the ATO's rental property guide and cite it in the code.
