# T131: Make 45 inputs manageable

Status: done · Priority: P1 · Type: UX · Area: `InputPanel.tsx`, `Fields.tsx`

As built: errors from the server show at the top of the section they belong to, not beside the single field.

## What's wrong
A real property needs about 45 entries. All sections sit in one scrolling column, four are open at once, and nothing shows which amounts are still typical ones. An invalid entry turns the box red but doesn't say what is allowed.

## Acceptance tests (write first)
- [x] Quick start: price, state, dwelling, rent, loan and rate give an answer. Everything else is optional and says so.
- [x] Each closed section shows a one-line summary, such as "$500,000 at 6.00%, 30 years".
- [x] Fields still on a typical value are marked "Typical". Changing one removes the mark, and it can be put back.
- [x] Errors say what to do: "Enter an amount from $0 to $1,000,000". Server errors (422) appear beside the field.
- [x] Pasting `$500,000.50` or `6.25%` works.
- [x] Every control is at least 44 px high on touch screens.
- [x] Typing a price takes no slider. Sliders stay for rent, rate and growth, where people explore.

## Implementation
1. `Section` gets a `summary` prop, shown when closed. Only Loan starts open.
2. Order: The property · Loan · Buying costs · Holding costs · Tax · Selling · Assumptions. Land tax moves into Holding costs.
3. "Typical": compare with `startingInputs` and the dwelling defaults. Don't store a flag.
4. `NumberField`: pass `error` in. Message built from `min`, `limit` and `suffix`, linked with `aria-describedby`.
5. `DateField` in `Fields.tsx` replaces the two copied date blocks. Make it controlled, which also fixes T105 step 4.
6. `EditableTable` in `Fields.tsx`: used by rate changes, lump sums, valuations, depreciation, owners and tracker rows. Build it once, here.
7. Sliders: `slider={false}` for buying costs and holding costs. This roughly halves the panel's height.

## Notes
Needs T108 step 4 for server errors. Do it before T112 and T121 add more fields.
