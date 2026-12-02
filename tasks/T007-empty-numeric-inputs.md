# T007 — Clearing a numeric field forces it to 0

Status: todo · Priority: P1 · Area: `src/App.js` (`parseInputValue`, controlled inputs)

## Problem
`parseInputValue('')` returns `0`, and the inputs are controlled (`value={formValues.x}`). When a user deletes the contents of a field it shows `0` right away, so typing a new value produces "0650000". Required fields can never be empty, so their validation messages never get a chance to show.

## Acceptance tests (write first, React Testing Library)
- [ ] Clearing "Property value" leaves the input's value as `''`, not `'0'`.
- [ ] An empty required field shows its validation error and disables Calculate (or blocks submit).
- [ ] An empty optional field (offset, extra repayment) counts as 0 in the calculation.

## Implementation notes
Store the raw strings in form state, and convert them to numbers in `getValidationErrors` and on submit. Do not add a form library.
