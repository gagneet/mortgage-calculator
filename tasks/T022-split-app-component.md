# T022 — `App.js` is a 767-line component

Status: todo · Priority: P3 · Area: `src/App.js`

## Problem
Form state, validation, derived calculations, guidance text and the chart all live in one file. That is fine today, but T007, T009, T011, T012, T013 and T015 all add to it.

## Approach (do this when the second of those tasks lands, not before)
- Move the pure helpers (`getValidationErrors`, `getPayoffTimeline`, `getLoanAmount`, `getDepositRatio`) to `src/utils/form.js` and unit-test them directly.
- Extract `<BalanceChart>` and `<SummaryPanel>` only if the file still exceeds about 500 lines after that.

## Acceptance
- [ ] All existing App tests pass unchanged.
- [ ] New helper unit tests exist for validation edge cases (currently tested only through the UI).
