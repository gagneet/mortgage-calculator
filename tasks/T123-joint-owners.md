# T123: More than one owner

Status: todo · Priority: P2 · Type: Missing · Area: `backend/app/models/property.py` `Tax`, `backend/app/calculations/returns.py`, `backend/app/calculations/tax.py`

## What's wrong
Tax is for one person who owns everything. Co-owners split rent, deductions and gains by their legal share, each at their own tax rate.

## Acceptance tests (write first)
- [ ] `tax.owners: [{share, other_income_cents}]`, one to four, shares add to 1. The current payload still works.
- [ ] One owner at 100% gives the same result as today, to the cent.
- [ ] Two equal owners on the same income: tax is worked out on each half separately, then added.
- [ ] Waiting losses and the 30% minimum on gains are tracked for each owner.
- [ ] Land tax for joint owners is either handled per state or the page says it isn't.

## Implementation
1. `Tax.owners: list[Owner]` with `share` and `other_income_cents`. A validator checks that shares add to 1 within 0.0001. `other_income_cents` alone means one owner.
2. `returns.py`: move the per-person work into a function: `rental_tax`, `gain_tax`, waiting losses and `sale_year_tax`. Run it for each owner with `net * share` and `gain * share`, then add. Property-level amounts (deductions, cost base, selling costs) stay outside.
3. Each owner has their own `waiting` total.
4. The savings comparison uses one marginal rate. Weight it by share.
5. Return `owners: [{share, tax_cents, waiting_losses_cents}]` for each tax year.
6. UI, Tax: "Who owns it": "Just me" or "More than one person". Then a row for each owner with share and income. The last share fills itself in.
7. Land tax: keep the single-owner scale, and show a note for joint owners.

## Notes
The README lists this as a limit today, so update it.
