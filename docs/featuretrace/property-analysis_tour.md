# FeatureTrace Tour: `property-analysis`

> **Auto-generated** by `repolens featuretrace map` from `@featuretrace:property-analysis` markers.
> Edit the markers in source files; re-run to refresh this tour.

---

## Quick Reference

| Aspect | Detail |
|--------|--------|
| Files in chain | 65 |

---

## Step-by-Step Walkthrough

### 🖥 Frontend Layer

**Step 1** — `frontend/app/page.tsx`

> the page: saved properties, inputs, recalculation and views

**Data flow:** InputPanel -&gt; analyse() -&gt; views; every edit -&gt; scenarios.save()

**Related files:**
- `frontend/components/InputPanel.tsx, frontend/components/views/Overview.tsx, frontend/lib/api.ts, frontend/lib/scenarios.ts`

---

**Step 2** — `frontend/components/Charts.tsx`

> every chart

**Data flow:** Analysis.tax_years, Analysis.months -&gt; charts -&gt; views

**Related files:**
- `frontend/components/views/Overview.tsx, frontend/lib/format.ts`

---

**Step 3** — `frontend/components/CostInputs.tsx`

> rent, named costs and land tax

**Data flow:** form fields -&gt; onChange() -&gt; income, cost_lines, land_tax

**Related files:**
- `frontend/components/InputPanel.tsx, frontend/lib/defaults.ts`

---

**Step 4** — `frontend/components/DataControls.tsx`

> refresh the published figures, or put the whole calculator back to its defaults

**Data flow:** DataControls -&gt; page -&gt; getOptions(), scenarios.save()

**Related files:**
- `frontend/app/page.tsx, frontend/lib/scenarios.ts`

---

**Step 5** — `frontend/components/DwellingPicker.tsx`

> choose the dwelling type

**Data flow:** GET /api/property/options -&gt; DwellingPicker -&gt; InputPanel

**Related files:**
- `frontend/components/InputPanel.tsx`

---

**Step 6** — `frontend/components/Fields.tsx`

> the text box, slider, dropdown, date and editable table controls

**Data flow:** typed dollars, percent or date -&gt; onChange() -&gt; cents, percent or ISO date

**Related files:**
- `frontend/components/InputPanel.tsx, frontend/lib/paste.ts`

---

**Step 7** — `frontend/components/InputPanel.tsx`

> every input for an analysis

**Data flow:** form fields -&gt; onChange() -&gt; AnalysisRequest

**Related files:**
- `frontend/app/page.tsx, frontend/components/LoanInputs.tsx, frontend/components/CostInputs.tsx, frontend/components/TaxInputs.tsx`

---

**Step 8** — `frontend/components/LoanInputs.tsx`

> the loan's inputs, for one part of it

**Data flow:** form fields -&gt; onChange() -&gt; AnalysisRequest.loans

**Related files:**
- `frontend/components/InputPanel.tsx, frontend/components/Fields.tsx`

---

**Step 9** — `frontend/components/RentLedger.tsx`

> what the weekly rent covers and where it runs out

**Data flow:** one Analysis.years row -&gt; RentLedger -&gt; Overview

**Related files:**
- `frontend/components/views/Overview.tsx, frontend/lib/format.ts`

---

**Step 10** — `frontend/components/ReportTable.tsx`

> the report table: column groups, open rows, totals, phone layout and CSV

**Data flow:** Column[], rows -&gt; ReportTable -&gt; views

**Related files:**
- `frontend/lib/columns.ts, frontend/lib/export.ts`

---

**Step 11** — `frontend/components/ScenarioBar.tsx`

> name, save, open, export and import properties

**Data flow:** ScenarioBar -&gt; page -&gt; scenarios.save()

**Related files:**
- `frontend/lib/scenarios.ts, frontend/app/page.tsx`

---

**Step 12** — `frontend/components/Sentence.tsx`

> the whole first screen's questions as one sentence

**Data flow:** Sentence -&gt; quick edits -&gt; page inputs

**Related files:**
- `frontend/lib/quick.ts, frontend/components/views/RealityView.tsx`

---

**Step 13** — `frontend/components/SettlementInputs.tsx`

> the settlement statement, entered once and checked

**Data flow:** form fields -&gt; balanceDue(), buyingCosts() -&gt; onChange() -&gt; AnalysisRequest

**Related files:**
- `frontend/components/InputPanel.tsx, frontend/lib/settlement.ts`

---

**Step 14** — `frontend/components/Table.tsx`

> the figure, simple lines and signed amount used across the results

**Data flow:** cents -&gt; signed(), Figure, Lines -&gt; views

**Related files:**
- `frontend/components/ReportTable.tsx, frontend/components/views/Overview.tsx`

---

**Step 15** — `frontend/components/TaxInputs.tsx`

> owners, income and depreciation

**Data flow:** form fields or a pasted report -&gt; onChange() -&gt; AnalysisRequest.tax

**Related files:**
- `frontend/components/InputPanel.tsx, frontend/lib/paste.ts`

---

**Step 16** — `frontend/components/YearPicker.tsx`

> choose a year, with previous and next

**Data flow:** YearPicker -&gt; onChange() -&gt; Overview, CostsView, TaxView, SellingView

**Related files:**
- `frontend/app/page.tsx`

---

**Step 17** — `frontend/components/views/CompareView.tsx`

> compare saved properties, loans, and plan the deposit

**Data flow:** Scenario[] -&gt; analyse() -&gt; Properties; offers -&gt; compareLoans() -&gt; Loans

**Related files:**
- `frontend/components/views/DepositPlan.tsx, backend/app/calculations/refinance.py`

---

**Step 18** — `frontend/components/views/CostsView.tsx`

> one year's income and costs by month, and all years side by side

**Data flow:** Analysis.months -&gt; monthTable() -&gt; CostsView; real amounts -&gt; onChange()

**Related files:**
- `frontend/lib/months.ts, frontend/components/Charts.tsx`

---

**Step 19** — `frontend/components/views/DepositPlan.tsx`

> savings against what is due before settlement

**Data flow:** savings and payments -&gt; savingsPlan() -&gt; DepositPlan

**Related files:**
- `frontend/lib/savings.ts, frontend/components/views/CompareView.tsx`

---

**Step 20** — `frontend/components/views/FinishIn.tsx`

> what to pay a month for every year the loan could finish in

**Data flow:** Analysis.finish_in -&gt; FinishIn -&gt; WhatIfView

**Related files:**
- `backend/app/calculations/payoff.py, frontend/components/views/WhatIfView.tsx`

---

**Step 21** — `frontend/components/views/LoanView.tsx`

> the loan as planned and as paid

**Data flow:** Analysis.loan, Analysis.months -&gt; LoanView -&gt; page

**Related files:**
- `frontend/lib/columns.ts, frontend/components/Charts.tsx`

---

**Step 22** — `frontend/components/views/Overview.tsx`

> what it costs, the cash to buy, and every year

**Data flow:** Analysis -&gt; Overview -&gt; page

**Related files:**
- `frontend/components/RentLedger.tsx, frontend/components/Charts.tsx, frontend/components/ReportTable.tsx`

---

**Step 23** — `frontend/components/views/RealityView.tsx`

> the reality check: today's rent, rate, costs and rules, with nothing growing

**Data flow:** Analysis.reality, Options.reference.rules -&gt; RealityView -&gt; page

**Related files:**
- `backend/app/calculations/reality.py, backend/app/data/rules.json, frontend/components/Sentence.tsx`

---

**Step 24** — `frontend/components/views/SellingView.tsx`

> the result of selling in any year

**Data flow:** Analysis.tax_years[].sale -&gt; SellingView -&gt; page

**Related files:**
- `frontend/lib/columns.ts, backend/app/calculations/returns.py`

---

**Step 25** — `frontend/components/views/Standing.tsx`

> the loan today, and what extra payments have done

**Data flow:** Analysis.standing -&gt; Standing -&gt; LoanView

**Related files:**
- `backend/app/calculations/payoff.py, frontend/components/views/LoanView.tsx`

---

**Step 26** — `frontend/components/views/TaxView.tsx`

> what tax changes in each year

**Data flow:** Analysis.tax_years -&gt; TaxView -&gt; page

**Related files:**
- `frontend/lib/columns.ts, backend/app/calculations/returns.py`

---

**Step 27** — `frontend/components/views/TrackView.tsx`

> the bank's statement against the plan

**Data flow:** statement rows -&gt; reconcile() -&gt; TrackView; rows -&gt; onChange() -&gt; AnalysisRequest.loans

**Related files:**
- `backend/app/calculations/tracker.py, frontend/lib/paste.ts`

---

**Step 28** — `frontend/components/views/WhatIfView.tsx`

> pay the loan off sooner: pick a finish date or an extra amount, and read one answer

**Data flow:** AnalysisRequest + trial -&gt; analyse() -&gt; WhatIfView -&gt; page

**Related files:**
- `frontend/components/views/FinishIn.tsx, frontend/lib/whatif.ts, frontend/app/page.tsx`

---

**Step 29** — `frontend/lib/actuals.ts`

> what a real amount says about later years

**Data flow:** a cost line or rent -&gt; plannedCents(), looksOneOff() -&gt; CostsView

**Related files:**
- `frontend/components/views/CostsView.tsx, backend/app/calculations/ledger.py`

---

**Step 30** — `frontend/lib/api.ts`

> types and requests for the analysis API

**Data flow:** page -&gt; analyse(), reconcile(), compareLoans() -&gt; POST /api/property/*

**Related files:**
- `frontend/app/page.tsx, backend/app/routes/property.py`

---

**Step 31** — `frontend/lib/columns.ts`

> what each report column holds and how it is written

**Data flow:** TaxYear[], MonthRow[] -&gt; Column[] -&gt; ReportTable, toCsv()

**Related files:**
- `frontend/components/ReportTable.tsx, frontend/lib/export.ts`

---

**Step 32** — `frontend/lib/dates.ts`

> ISO dates without time zones

**Data flow:** ISO date -&gt; addMonths(), repaymentMonth() -&gt; inputs and tables

**Related files:**
- `frontend/lib/defaults.ts, frontend/components/LoanInputs.tsx`

---

**Step 33** — `frontend/lib/defaults.ts`

> the inputs a new property starts with

**Data flow:** GET /api/property/options -&gt; startingInputs() -&gt; page, scenarios

**Related files:**
- `frontend/app/page.tsx, frontend/lib/scenarios.ts`

---

**Step 34** — `frontend/lib/export.ts`

> reports as CSV files

**Data flow:** Column[], rows -&gt; toCsv() -&gt; download()

**Related files:**
- `frontend/lib/columns.ts, frontend/components/ReportTable.tsx`

---

**Step 35** — `frontend/lib/format.ts`

> the only place that turns cents into dollars

**Data flow:** API cents -&gt; dollars(), dollarsAndCents() -&gt; page

**Related files:**
- `frontend/components/ReportTable.tsx, frontend/components/RentLedger.tsx`

---

**Step 36** — `frontend/lib/months.ts`

> cut the monthly ledger into rows and tax years

**Data flow:** Analysis.months -&gt; rowsOf(), monthTable() -&gt; LoanView, CostsView

**Related files:**
- `backend/app/calculations/ledger.py, frontend/components/views/CostsView.tsx`

---

**Step 37** — `frontend/lib/paste.ts`

> read amounts, dates and tables pasted from a spreadsheet or bank

**Data flow:** pasted text or CSV -&gt; parseStatement(), parseDepreciation() -&gt; preview

**Related files:**
- `frontend/components/views/TrackView.tsx, frontend/components/TaxInputs.tsx`

---

**Step 38** — `frontend/lib/quick.ts`

> the few answers the reality check asks for, kept in the ordinary saved property

**Data flow:** Sentence -&gt; quick edits -&gt; AnalysisRequest -&gt; analyse()

**Related files:**
- `frontend/components/Sentence.tsx, frontend/components/views/RealityView.tsx`

---

**Step 39** — `frontend/lib/savings.ts`

> whether the deposit is ready by settlement

**Data flow:** savings and payments -&gt; savingsPlan() -&gt; DepositPlan

**Related files:**
- `frontend/components/views/DepositPlan.tsx`

---

**Step 40** — `frontend/lib/scenarios.ts`

> save, open and share properties in this browser

**Data flow:** page -&gt; save() -&gt; localStorage; file -&gt; parse() -&gt; page

**Related files:**
- `frontend/app/page.tsx, frontend/components/ScenarioBar.tsx`

---

**Step 41** — `frontend/lib/settlement.ts`

> whether a settlement statement adds up, and the buying costs it gives

**Data flow:** SettlementInputs -&gt; balanceDue(), buyingCosts() -&gt; AnalysisRequest.purchase

**Related files:**
- `frontend/components/SettlementInputs.tsx, frontend/lib/api.ts`

---

**Step 42** — `frontend/lib/whatif.ts`

> a trial of rates and payments on top of a saved property

**Data flow:** AnalysisRequest, Trial -&gt; withTrial() -&gt; analyse()

**Related files:**
- `frontend/components/views/WhatIfView.tsx`

---

### 🔌 Router Layer

**Step 43** — `backend/app/routes/property.py`

> the options, analyse, reconcile, export and compare endpoints

**Data flow:** page -&gt; analyse_property() -&gt; value_path(), analyse(), after_tax()

**Related files:**
- `backend/app/models/property.py, backend/app/calculations/property.py, frontend/lib/api.ts`

---

### ⚙️ Service Layer

**Step 44** — `backend/app/calculations/payoff.py`

> what to pay to finish the loan in a chosen number of years

**Data flow:** loan parts -&gt; finish_in() -&gt; AnalysisResult.finish_in

**Related files:**
- `backend/app/calculations/property.py, frontend/components/views/FinishIn.tsx`

---

### 🏛 Domain Layer

**Step 45** — `backend/app/calculations/export.py`

> the analysis as an Excel file

**Data flow:** POST /api/property/export -&gt; workbook() -&gt; .xlsx bytes

**Related files:**
- `backend/app/routes/property.py, backend/tests/test_reports.py`

---

**Step 46** — `backend/app/calculations/ledger.py`

> one row a month, behind every report

**Data flow:** analyse() -&gt; Ledger -&gt; total_by() -&gt; years, tax_years, months

**Related files:**
- `backend/app/calculations/property.py, backend/app/calculations/returns.py, backend/tests/test_ledger.py`

---

**Step 47** — `backend/app/calculations/loan.py`

> loan repayments, interest and payoff date

**Data flow:** analyse() -&gt; amortise() -&gt; summarise()

**Related files:**
- `backend/app/calculations/property.py, backend/app/calculations/tracker.py, backend/tests/test_loan.py`

---

**Step 48** — `backend/app/calculations/property.py`

> holding costs by dwelling and state, and the yearly projection

**Data flow:** POST /api/property/analyse -&gt; analyse() -&gt; amortise(), land_tax_cents() -&gt; Ledger

**Related files:**
- `backend/app/routes/property.py, backend/app/calculations/loan.py, backend/app/calculations/ledger.py`

---

**Step 49** — `backend/app/calculations/reality.py`

> one ordinary year at today's figures and rules, with nothing growing

**Data flow:** AnalysisRequest, analysis -&gt; reality() -&gt; POST /api/property/analyse

**Related files:**
- `backend/app/data/rules.json, backend/app/calculations/reference.py, frontend/components/views/RealityView.tsx`

---

**Step 50** — `backend/app/calculations/reference.py`

> cash rate and inflation history with their sources

**Data flow:** backend/app/data/*.json -&gt; reference_data() -&gt; GET /api/property/options

**Related files:**
- `backend/app/routes/property.py, backend/tests/test_reports.py`

---

**Step 51** — `backend/app/calculations/refinance.py`

> compare the current loan with other offers

**Data flow:** POST /api/property/compare-loans -&gt; compare() -&gt; amortise()

**Related files:**
- `backend/app/calculations/loan.py, backend/app/routes/property.py, backend/tests/test_reports.py`

---

**Step 52** — `backend/app/calculations/returns.py`

> cash to buy, tax each year, and the result of selling in any year

**Data flow:** analyse_property() -&gt; after_tax() -&gt; person(), total_tax(), gain_tax()

**Related files:**
- `backend/app/calculations/tax.py, backend/app/calculations/property.py, backend/tests/test_tax.py`

---

**Step 53** — `backend/app/calculations/tax.py`

> stamp duty, income tax and capital gains tax rules

**Data flow:** after_tax() -&gt; total_tax(), gain_tax(); analyse_property() -&gt; stamp_duty_cents()

**Related files:**
- `backend/app/calculations/returns.py, backend/tests/test_tax.py`

---

**Step 54** — `backend/app/calculations/tracker.py`

> check bank statement rows and project from the real balance

**Data flow:** POST /api/property/reconcile -&gt; reconcile(); analyse() -&gt; known_months() -&gt; amortise()

**Related files:**
- `backend/app/calculations/loan.py, backend/app/routes/property.py, backend/tests/test_loan.py`

---

**Step 55** — `backend/app/calculations/value.py`

> what the property is worth on any day

**Data flow:** analyse(), after_tax() -&gt; value_path() -&gt; value on a day

**Related files:**
- `backend/app/calculations/property.py, backend/app/calculations/returns.py, backend/tests/test_ledger.py`

---

### 📐 Model Layer

**Step 56** — `backend/app/models/property.py`

> request validation, in cents

**Data flow:** JSON body -&gt; AnalysisRequest -&gt; analyse_property()

**Related files:**
- `backend/app/routes/property.py`

---

### 🧪 Test Layer

**Step 57** — `backend/tests/bench.py`

> how long one analysis takes

**Data flow:** analyse_property() -&gt; timings

**Related files:**
- `docs/decisions/engine-language.md`

---

**Step 58** — `backend/tests/test_engine.py`

> engine, land tax and API checks

**Data flow:** test cases -&gt; analyse_property(), amortise(), land_tax_cents()

**Related files:**
- `backend/app/calculations/loan.py, backend/app/calculations/property.py`

---

**Step 59** — `backend/tests/test_ledger.py`

> the monthly ledger, dates, costs, values, owners and depreciation reports

**Data flow:** test cases -&gt; analyse_property(), value_path(), spread()

**Related files:**
- `backend/app/calculations/ledger.py, backend/app/calculations/value.py, backend/app/calculations/returns.py`

---

**Step 60** — `backend/tests/test_loan.py`

> loan options: held repayments, lump sums, daily interest, offset and statements

**Data flow:** test cases -&gt; amortise(), reconcile(), known_months()

**Related files:**
- `backend/app/calculations/loan.py, backend/app/calculations/tracker.py`

---

**Step 61** — `backend/tests/test_parity.py`

> the yearly report against a whole workbook

**Data flow:** parity fixture -&gt; analyse_property() -&gt; tax_years

**Related files:**
- `backend/app/calculations/ledger.py, backend/app/calculations/property.py`

---

**Step 62** — `backend/tests/test_real_life.py`

> a made-up property with the awkward parts of a real one

**Data flow:** real_life fixture -&gt; analyse_property(), reconcile_statement(), export_workbook()

**Related files:**
- `backend/app/calculations/loan.py, backend/app/calculations/tracker.py`

---

**Step 63** — `backend/tests/test_reports.py`

> loan comparison, Excel export and reference data checks

**Data flow:** test cases -&gt; compare_loans(), export_workbook(), options()

**Related files:**
- `backend/app/calculations/refinance.py, backend/app/calculations/export.py, backend/app/calculations/reference.py`

---

**Step 64** — `backend/tests/test_tax.py`

> stamp duty, income tax, capital gains and return checks

**Data flow:** test cases -&gt; stamp_duty_cents(), total_tax(), gain_tax(), analyse_property()

**Related files:**
- `backend/app/calculations/tax.py, backend/app/calculations/returns.py`

---

**Step 65** — `frontend/lib/lib.test.ts`

> checks for saving, pasting, exporting and the savings plan

**Data flow:** test cases -&gt; lib/*

**Related files:**
- `frontend/lib/scenarios.ts, frontend/lib/paste.ts, frontend/lib/export.ts, frontend/lib/savings.ts`

---
