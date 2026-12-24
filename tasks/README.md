# Tasks

Nothing is open. T101 to T157 are done, and their files are in [archive/](archive/).

- **T1xx files**: what was wrong, the tests, how it was built and, where it differs from the plan, "As built".
- [archive/DESIGN.md](archive/DESIGN.md): the screens, and where every workbook table and column went.
- [archive/ENGINE.md](archive/ENGINE.md): the reference code the loan changes started from. `backend/app/calculations/loan.py` is what runs.

Put a new task in this folder as `T158-short-name.md`, with a status of `todo`, `in-progress`, `done` or `wontfix`. Move it to `archive/` when it's done. This repository is public: test figures are made up, so keep real statements, addresses and the workbook out of it.

## Every new input

1. Field in `models/property.py`, with a default that leaves results unchanged.
2. Pass it through `routes/property.py`. `Purchase`, `Tax` and `Sale` are unpacked into `after_tax`, so a field without a matching argument breaks every request.
3. Type in `lib/api.ts`, default in `startingInputs`, control in `InputPanel.tsx`.
4. Regenerate the repolens files in the order CLAUDE.md gives, then run `./check.sh`.

Work in a copy: the server's checkout is production.

## Done

T101 to T134 were written at commit `a61a465` by comparing an investment property workbook with the code. T135 to T148 were written at `341794c` (version 2.0.0), after entering a real property's statements, agent summaries and notices. T149 to T153 came from using version 2.1.0 with a real loan.

| ID | Priority | Type | Title |
|----|----------|------|-------|
| [T101](archive/T101-hold-repayment.md) | P0 | Missing | Option to keep paying the same amount when the rate falls |
| [T102](archive/T102-dated-lump-sums.md) | P0 | Missing | One-off extra payments and redraws on a date |
| [T103](archive/T103-act-unit-land-tax.md) | P0 | Bug | ACT land tax for units uses the wrong method |
| [T104](archive/T104-settlement-date.md) | P0 | Bug | Settlement date is separate from the first repayment |
| [T105](archive/T105-save-and-share.md) | P1 | Missing | Save, reopen and share a property |
| [T106](archive/T106-daily-interest.md) | P1 | Missing | Daily interest option that matches a bank statement |
| [T107](archive/T107-loan-tracker.md) | P1 | Missing | Track the real loan against the plan |
| [T108](archive/T108-rate-changes-by-date.md) | P1 | Bug + missing | Rate changes by date, more than ten, and no silent duplicates |
| [T109](archive/T109-depreciation-schedule.md) | P1 | Missing | Enter a quantity surveyor's schedule year by year |
| [T110](archive/T110-current-year-view.md) | P1 | Bug | Show today, not only year one |
| [T111](archive/T111-value-path.md) | P2 | Missing | Real valuations and growth that varies |
| [T112](archive/T112-itemised-costs.md) | P2 | Missing | More cost lines, and real amounts by year or month |
| [T113](archive/T113-split-loans.md) | P2 | Missing | Split loans |
| [T114](archive/T114-interest-only.md) | P2 | Missing | Interest-only period |
| [T115](archive/T115-offset-account.md) | P2 | Missing | Offset account |
| [T116](archive/T116-repayment-frequency.md) | P3 | Missing | Weekly and fortnightly repayments |
| [T117](archive/T117-compare-loans.md) | P2 | Missing | Compare lenders and work out a refinance |
| [T118](archive/T118-compare-properties.md) | P2 | Missing | Compare properties and deposits side by side |
| [T119](archive/T119-deposit-plan.md) | P3 | Missing | Savings plan towards settlement |
| [T120](archive/T120-export.md) | P2 | Missing | Export to Excel and CSV |
| [T121](archive/T121-buying-costs.md) | P1 | Missing | Missing buying costs, improvements and borrowed insurance |
| [T122](archive/T122-more-charts.md) | P3 | Missing | Cost breakdown and interest against growth |
| [T123](archive/T123-joint-owners.md) | P2 | Missing | More than one owner |
| [T124](archive/T124-monthly-ledger.md) | P0 | Foundation | One monthly ledger behind every report |
| [T125](archive/T125-report-navigation.md) | P1 | UX | Separate views instead of one long page |
| [T126](archive/T126-report-table.md) | P1 | UX | A report table that works on a phone |
| [T127](archive/T127-year-report.md) | P1 | Report | Year by year report |
| [T128](archive/T128-monthly-report.md) | P2 | Report | Income and costs by month |
| [T129](archive/T129-loan-report.md) | P1 | Report | Loan report |
| [T130](archive/T130-selling-report.md) | P2 | Report | Selling report |
| [T131](archive/T131-input-experience.md) | P1 | UX | Make 45 inputs manageable |
| [T132](archive/T132-reference-data.md) | P3 | Missing | CPI, cash rate and typical growth as reference data |
| [T133](archive/T133-workbook-parity.md) | P1 | Test | Test that the reports match a known workbook |
| [T134](archive/T134-engine-speed.md) | P2 | Performance | Keep Python, and make it faster |
| [T135](archive/T135-minimum-from-real-balance.md) | P0 | Bug | The minimum repayment ignores what is really owed |
| [T136](archive/T136-actuals-and-forecasts.md) | P0 | Bug | A real amount of $0 wipes out every later year |
| [T137](archive/T137-bank-csv-import.md) | P0 | Bug | CommBank's home loan CSV imports as a $0 balance |
| [T138](archive/T138-work-already-in-report.md) | P1 | Bug | Building work is claimed twice when a depreciation report is entered |
| [T139](archive/T139-land-tax-by-year.md) | P1 | Missing | Land tax needs each year's own amount |
| [T140](archive/T140-dated-bills.md) | P1 | Missing | Enter bills by date, and costs that start or stop |
| [T141](archive/T141-rent-by-date.md) | P1 | Missing | Rent changes on a date, not once a year |
| [T142](archive/T142-balance-at-30-june.md) | P1 | Bug | Year tables show the July balance as the June one |
| [T143](archive/T143-bank-interest-for-tax.md) | P1 | Missing | Let the tax view use the interest the bank reports |
| [T144](archive/T144-agent-fee-changes.md) | P2 | Missing | Agent fees change when the agent does |
| [T145](archive/T145-owner-schedules.md) | P2 | Missing | Each owner's own depreciation report |
| [T146](archive/T146-settlement-statement.md) | P2 | UX | Enter the settlement statement once and prove it adds up |
| [T147](archive/T147-minimum-warning.md) | P1 | Missing | Warn when the bank's minimum passes what you pay |
| [T148](archive/T148-real-life-fixture.md) | P0 | Test | A made-up loan that behaves like a real one |
| [T149](archive/T149-finish-in-years.md) | P1 | Missing | What to pay to finish the loan in X years |
| [T150](archive/T150-between-rate-rise-and-new-minimum.md) | P1 | Bug | The weeks between a rate rise and the lender's new minimum |
| [T151](archive/T151-early-bills.md) | P2 | Bug | A bill due a few days early is counted twice |
| [T152](archive/T152-what-if.md) | P1 | Missing | Facts on one side, guesses on the other |
| [T153](archive/T153-tax-rate.md) | P1 | Missing | A tax rate instead of an income |
| [T154](archive/T154-reality-check.md) | P1 | Missing | A facts-only first screen, with as little to enter as possible |
| [T155](archive/T155-pay-it-off-sooner.md) | P1 | UX | One slider and one answer for paying the loan off sooner |
| [T156](archive/T156-payoff-savings.md) | P1 | Bug | Savings on "Pay it off sooner" compare unlike plans |
| [T157](archive/T157-refresh-and-reset.md) | P2 | Missing | Refresh the figures, and reset to the defaults |
