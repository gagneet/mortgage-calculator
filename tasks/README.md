# Task backlog: matching the investment workbook

Written 2026-12-24 at commit `a61a465`, by comparing an investment property workbook with the code and the live site. Numbering starts at T101 so it doesn't clash with the old app's T001 to T022.

- **T1xx files**: what's wrong, tests to write first, and how to build it.
- [DESIGN.md](DESIGN.md): the screens, and where every workbook table and column goes.
- [ENGINE.md](ENGINE.md): tested reference code for the loan changes.

Status values: `todo` · `in-progress` · `done` · `wontfix`. This repository is public: test figures are made up, so keep real statements, addresses and the workbook out of it.

## Build order

1. **Correct today's answers:** T103, T104, T110.
2. **Foundation:** T124 (ledger), T101, T102, T108, T106, then T133 (parity test).
3. **Make it usable:** T131, T105, T125, T126.
4. **Main reports:** T127, T129, T121, T109, T130.
5. **Depth:** T112, T128, T107, T111, T113, T114, T115, T123, T120.
6. **Compare and extras:** T117, T118, T134, T122, T119, T116, T132.

### Second round: T135 to T148

Written 2026-12-24 at commit `341794c` (version 2.0.0), after entering a real property's statements, agent summaries and notices.

1. **Wrong answers today:** T148 (fixture, failing first), then T135, T136, T137.
2. **Wrong for some users:** T138, T142, T139, T143.
3. **Make real data fit:** T140, T141, T147.
4. **Finish:** T144, T145, T146.

T135 changes results for anyone with extra repayments and a rate change, so say so in the release notes. Saved properties from 2.0.0 must still load after every task.

## Every new input

1. Field in `models/property.py`, with a default that leaves results unchanged.
2. Pass it through `routes/property.py`. `Purchase`, `Tax` and `Sale` are unpacked into `after_tax`, so a field without a matching argument breaks every request.
3. Type in `lib/api.ts`, default in `startingInputs`, control in `InputPanel.tsx`.
4. Regenerate the repolens files in the order CLAUDE.md gives, then run `./check.sh`.

Work in a copy: the server's checkout is production.

## Tasks

| ID | Priority | Type | Title |
|----|----------|------|-------|
| [T101](T101-hold-repayment.md) | P0 | Missing | Option to keep paying the same amount when the rate falls |
| [T102](T102-dated-lump-sums.md) | P0 | Missing | One-off extra payments and redraws on a date |
| [T103](T103-act-unit-land-tax.md) | P0 | Bug | ACT land tax for units uses the wrong method |
| [T104](T104-settlement-date.md) | P0 | Bug | Settlement date is separate from the first repayment |
| [T105](T105-save-and-share.md) | P1 | Missing | Save, reopen and share a property |
| [T106](T106-daily-interest.md) | P1 | Missing | Daily interest option that matches a bank statement |
| [T107](T107-loan-tracker.md) | P1 | Missing | Track the real loan against the plan |
| [T108](T108-rate-changes-by-date.md) | P1 | Bug + missing | Rate changes by date, more than ten, and no silent duplicates |
| [T109](T109-depreciation-schedule.md) | P1 | Missing | Enter a quantity surveyor's schedule year by year |
| [T110](T110-current-year-view.md) | P1 | Bug | Show today, not only year one |
| [T111](T111-value-path.md) | P2 | Missing | Real valuations and growth that varies |
| [T112](T112-itemised-costs.md) | P2 | Missing | More cost lines, and real amounts by year or month |
| [T113](T113-split-loans.md) | P2 | Missing | Split loans |
| [T114](T114-interest-only.md) | P2 | Missing | Interest-only period |
| [T115](T115-offset-account.md) | P2 | Missing | Offset account |
| [T116](T116-repayment-frequency.md) | P3 | Missing | Weekly and fortnightly repayments |
| [T117](T117-compare-loans.md) | P2 | Missing | Compare lenders and work out a refinance |
| [T118](T118-compare-properties.md) | P2 | Missing | Compare properties and deposits side by side |
| [T119](T119-deposit-plan.md) | P3 | Missing | Savings plan towards settlement |
| [T120](T120-export.md) | P2 | Missing | Export to Excel and CSV |
| [T121](T121-buying-costs.md) | P1 | Missing | Missing buying costs, improvements and borrowed insurance |
| [T122](T122-more-charts.md) | P3 | Missing | Cost breakdown and interest against growth |
| [T123](T123-joint-owners.md) | P2 | Missing | More than one owner |
| [T124](T124-monthly-ledger.md) | P0 | Foundation | One monthly ledger behind every report |
| [T125](T125-report-navigation.md) | P1 | UX | Separate views instead of one long page |
| [T126](T126-report-table.md) | P1 | UX | A report table that works on a phone |
| [T127](T127-year-report.md) | P1 | Report | Year by year report |
| [T128](T128-monthly-report.md) | P2 | Report | Income and costs by month |
| [T129](T129-loan-report.md) | P1 | Report | Loan report |
| [T130](T130-selling-report.md) | P2 | Report | Selling report |
| [T131](T131-input-experience.md) | P1 | UX | Make 45 inputs manageable |
| [T132](T132-reference-data.md) | P3 | Missing | CPI, cash rate and typical growth as reference data |
| [T133](T133-workbook-parity.md) | P1 | Test | Test that the reports match a known workbook |
| [T134](T134-engine-speed.md) | P2 | Performance | Keep Python, and make it faster |
| [T135](T135-minimum-from-real-balance.md) | P0 | Bug | The minimum repayment ignores what is really owed |
| [T136](T136-actuals-and-forecasts.md) | P0 | Bug | A real amount of $0 wipes out every later year |
| [T137](T137-bank-csv-import.md) | P0 | Bug | CommBank's home loan CSV imports as a $0 balance |
| [T138](T138-work-already-in-report.md) | P1 | Bug | Building work is claimed twice when a depreciation report is entered |
| [T139](T139-land-tax-by-year.md) | P1 | Missing | Land tax needs each year's own amount |
| [T140](T140-dated-bills.md) | P1 | Missing | Enter bills by date, and costs that start or stop |
| [T141](T141-rent-by-date.md) | P1 | Missing | Rent changes on a date, not once a year |
| [T142](T142-balance-at-30-june.md) | P1 | Bug | Year tables show the July balance as the June one |
| [T143](T143-bank-interest-for-tax.md) | P1 | Missing | Let the tax view use the interest the bank reports |
| [T144](T144-agent-fee-changes.md) | P2 | Missing | Agent fees change when the agent does |
| [T145](T145-owner-schedules.md) | P2 | Missing | Each owner's own depreciation report |
| [T146](T146-settlement-statement.md) | P2 | UX | Enter the settlement statement once and prove it adds up |
| [T147](T147-minimum-warning.md) | P1 | Missing | Warn when the bank's minimum passes what you pay |
| [T148](T148-real-life-fixture.md) | P0 | Test | A made-up loan that behaves like a real one |
