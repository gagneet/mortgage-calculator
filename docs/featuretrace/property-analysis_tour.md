# FeatureTrace Tour: `property-analysis`

> **Auto-generated** by `repolens featuretrace map` from `@featuretrace:property-analysis` markers.
> Edit the markers in source files; re-run to refresh this tour.

---

## Quick Reference

| Aspect | Detail |
|--------|--------|
| Files in chain | 14 |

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

**Step 8** — `frontend/lib/api.ts`

> types and requests for the analysis API

**Data flow:** page -&gt; analyse() -&gt; POST /api/property/analyse

**Related files:**
- `frontend/app/page.tsx, backend/app/routes/property.py`

---

**Step 9** — `frontend/lib/format.ts`

> the only place that turns cents into dollars

**Data flow:** API cents -&gt; dollars(), dollarsAndCents() -&gt; page

**Related files:**
- `frontend/components/Results.tsx, frontend/components/RentLedger.tsx`

---

### 🔌 Router Layer

**Step 10** — `backend/app/routes/property.py`

> GET /api/property/options and POST /api/property/analyse

**Data flow:** page -&gt; analyse_property() -&gt; analyse()

**Related files:**
- `backend/app/models/property.py, backend/app/calculations/property.py, frontend/lib/api.ts`

---

### 🏛 Domain Layer

**Step 11** — `backend/app/calculations/loan.py`

> loan repayments, interest and payoff date

**Data flow:** analyse() -&gt; amortise() -&gt; summarise()

**Related files:**
- `backend/app/calculations/property.py, backend/tests/test_engine.py`

---

**Step 12** — `backend/app/calculations/property.py`

> holding costs by dwelling and state, and the yearly projection

**Data flow:** POST /api/property/analyse -&gt; analyse() -&gt; amortise(), land_tax_cents()

**Related files:**
- `backend/app/routes/property.py, backend/app/calculations/loan.py, backend/tests/test_engine.py`

---

### 📐 Model Layer

**Step 13** — `backend/app/models/property.py`

> request validation, in cents

**Data flow:** JSON body -&gt; AnalysisRequest -&gt; analyse_property()

**Related files:**
- `backend/app/routes/property.py`

---

### 🧪 Test Layer

**Step 14** — `backend/tests/test_engine.py`

> engine, land tax and API checks

**Data flow:** test cases -&gt; analyse_property(), amortise(), land_tax_cents()

**Related files:**
- `backend/app/calculations/loan.py, backend/app/calculations/property.py`

---
