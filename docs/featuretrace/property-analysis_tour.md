# FeatureTrace Tour: `property-analysis`

> **Auto-generated** by `repolens featuretrace map` from `@featuretrace:property-analysis` markers.
> Edit the markers in source files; re-run to refresh this tour.

---

## Quick Reference

| Aspect | Detail |
|--------|--------|
| Files in chain | 19 |

---

## Step-by-Step Walkthrough

### 🖥 Frontend Layer

**Step 1** — `frontend/app/page.tsx`

> the page: inputs, recalculation and results

**Data flow:** InputPanel -&gt; analyse() -&gt; Results

**Related files:**
- `frontend/components/InputPanel.tsx, frontend/components/Results.tsx, frontend/lib/api.ts`

---

**Step 2** — `frontend/components/Charts.tsx`

> charts over the loan term

**Data flow:** Analysis.years -&gt; Charts -&gt; page

**Related files:**
- `frontend/components/Results.tsx, frontend/lib/format.ts`

---

**Step 3** — `frontend/components/DwellingPicker.tsx`

> choose the dwelling type

**Data flow:** GET /api/property/options -&gt; DwellingPicker -&gt; InputPanel

**Related files:**
- `frontend/components/InputPanel.tsx`

---

**Step 4** — `frontend/components/Fields.tsx`

> the slider, text box and dropdown controls

**Data flow:** typed dollars or percent -&gt; onChange() -&gt; cents or percent

**Related files:**
- `frontend/components/InputPanel.tsx`

---

**Step 5** — `frontend/components/InputPanel.tsx`

> every input for an analysis

**Data flow:** form fields -&gt; onChange() -&gt; AnalysisRequest

**Related files:**
- `frontend/app/page.tsx, frontend/components/Fields.tsx, frontend/components/DwellingPicker.tsx, frontend/lib/api.ts`

---

**Step 6** — `frontend/components/RentLedger.tsx`

> what the weekly rent covers and where it runs out

**Data flow:** Analysis.years[0] -&gt; RentLedger -&gt; page

**Related files:**
- `frontend/components/Results.tsx, frontend/lib/format.ts`

---

**Step 7** — `frontend/components/Results.tsx`

> the results side of the page

**Data flow:** Analysis -&gt; Results -&gt; page

**Related files:**
- `frontend/app/page.tsx, frontend/components/RentLedger.tsx, frontend/components/Charts.tsx`

---

**Step 8** — `frontend/components/Returns.tsx`

> cash to buy, tax each year, and the result of selling

**Data flow:** Analysis.upfront, Analysis.tax_years -&gt; Returns -&gt; page

**Related files:**
- `frontend/components/Results.tsx, frontend/components/Table.tsx, backend/app/calculations/returns.py`

---

**Step 9** — `frontend/components/Table.tsx`

> the figure, table and signed amount used across the results

**Data flow:** cents -&gt; signed(), Figure, DataTable -&gt; page

**Related files:**
- `frontend/components/Results.tsx, frontend/components/Returns.tsx`

---

**Step 10** — `frontend/lib/api.ts`

> types and requests for the analysis API

**Data flow:** page -&gt; analyse() -&gt; POST /api/property/analyse

**Related files:**
- `frontend/app/page.tsx, backend/app/routes/property.py`

---

**Step 11** — `frontend/lib/format.ts`

> the only place that turns cents into dollars

**Data flow:** API cents -&gt; dollars(), dollarsAndCents() -&gt; page

**Related files:**
- `frontend/components/Results.tsx, frontend/components/RentLedger.tsx`

---

### 🔌 Router Layer

**Step 12** — `backend/app/routes/property.py`

> GET /api/property/options and POST /api/property/analyse

**Data flow:** page -&gt; analyse_property() -&gt; analyse(), after_tax()

**Related files:**
- `backend/app/models/property.py, backend/app/calculations/property.py, frontend/lib/api.ts`

---

### 🏛 Domain Layer

**Step 13** — `backend/app/calculations/loan.py`

> loan repayments, interest and payoff date

**Data flow:** analyse() -&gt; amortise() -&gt; summarise()

**Related files:**
- `backend/app/calculations/property.py, backend/tests/test_engine.py`

---

**Step 14** — `backend/app/calculations/property.py`

> holding costs by dwelling and state, and the yearly projection

**Data flow:** POST /api/property/analyse -&gt; analyse() -&gt; amortise(), land_tax_cents()

**Related files:**
- `backend/app/routes/property.py, backend/app/calculations/loan.py, backend/tests/test_engine.py`

---

**Step 15** — `backend/app/calculations/returns.py`

> cash to buy, tax each year, and the result of selling in any year

**Data flow:** analyse_property() -&gt; after_tax() -&gt; total_tax(), gain_tax()

**Related files:**
- `backend/app/calculations/tax.py, backend/app/calculations/property.py, backend/tests/test_tax.py`

---

**Step 16** — `backend/app/calculations/tax.py`

> stamp duty, income tax and capital gains tax rules

**Data flow:** after_tax() -&gt; total_tax(), gain_tax(); analyse_property() -&gt; stamp_duty_cents()

**Related files:**
- `backend/app/calculations/returns.py, backend/tests/test_tax.py`

---

### 📐 Model Layer

**Step 17** — `backend/app/models/property.py`

> request validation, in cents

**Data flow:** JSON body -&gt; AnalysisRequest -&gt; analyse_property()

**Related files:**
- `backend/app/routes/property.py`

---

### 🧪 Test Layer

**Step 18** — `backend/tests/test_engine.py`

> engine, land tax and API checks

**Data flow:** test cases -&gt; analyse_property(), amortise(), land_tax_cents()

**Related files:**
- `backend/app/calculations/loan.py, backend/app/calculations/property.py`

---

**Step 19** — `backend/tests/test_tax.py`

> stamp duty, income tax, capital gains and return checks

**Data flow:** test cases -&gt; stamp_duty_cents(), total_tax(), gain_tax(), analyse_property()

**Related files:**
- `backend/app/calculations/tax.py, backend/app/calculations/returns.py`

---
