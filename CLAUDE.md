# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Property Investment Calculator - A web application that transforms Excel-based loan calculations into an interactive, cloud-ready tool for property investment analysis. It models the loan, holding costs by dwelling type (strata, council rates, water and sewerage, land tax, insurance, upkeep) and the year-by-year cash flow and equity.

**Tech Stack:**
- **Frontend**: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Recharts
- **Backend**: Python FastAPI, numpy-financial for financial calculations
- **Purpose**: Convert Excel property investment calculations into a web application

## Development Commands

### Backend (Python FastAPI)

```bash
# From project root, navigate to backend
cd backend

# Activate virtual environment
source venv/bin/activate  # macOS/Linux
# venv\Scripts\activate    # Windows

# Install dependencies
pip install -r requirements.txt

# Run development server (with auto-reload)
python -m uvicorn app.main:app --reload --port 8000
```

**Backend runs on:** `http://localhost:8000`
- The documentation pages are off, because the site is public
- Health check: `http://localhost:8000/health`

### Frontend (Next.js)

```bash
# From project root, navigate to frontend
cd frontend

# Install dependencies (if needed)
npm install

# Run development server
npm run dev

# Build for production
npm run build

# Run production build
npm start

# Run linter
npm run lint
```

**Frontend runs on:** `http://localhost:3000`

### Checks

```bash
./check.sh                    # everything below, plus lint, types, npm audit and the repolens gates
(cd backend && venv/bin/python -m tests.test_engine && venv/bin/python -m tests.test_tax)
(cd frontend && npm test)     # lib/lib.test.ts
```

### Code guidelines (repolens)

`repolens.toml` holds the profile and `repolens rules show` prints the rules. In short:

- Look a function up before editing it: `repolens lens --lookup <name>`.
- Every public or exported symbol says what it is for. Files in the feature keep their
  `@featuretrace:property-analysis` header correct.
- `docs/repolens/canonical_owners.yaml` names the one owner of repayments, land tax, stamp duty, income tax and dollar formatting.
- After changing code, regenerate in the same commit, in this order:

```bash
repolens owners
repolens featuretrace map property-analysis --out docs/featuretrace
repolens featuretrace map --index --out docs/featuretrace
repolens lens                 # last: it hashes the tree
```

repolens is a private tool, so GitHub CI skips its gates. `check.sh` runs them locally and `deploy.sh` runs `check.sh`.

### Production

This working directory IS production: systemd, or launchd on the Mac (`com.gagneet.property-*`), runs `property-frontend`
(port 3010) and `property-backend` (port 8001) from it. Don't build or run `npm ci` here casually; test in a copy. `./deploy.sh` installs, checks,
builds and restarts both services (needs sudo). Service and nginx setup is in README.md.

## Architecture

Backend, `backend/app/`:

- `calculations/loan.py`: `amortise()` and everything about one loan: modes, dates, lump sums, offset, daily interest.
- `calculations/ledger.py`: one row a month, as `int64` cents. Every yearly table is a sum of these rows.
- `calculations/value.py`: the one value path. `calculations/property.py`: `DWELLINGS`, `LAND_TAX`, `analyse()`.
- `calculations/tax.py`: stamp duty, income tax, loss quarantining, capital gains tax. Rules only.
- `calculations/returns.py`: `after_tax()`, by tax year: cash to buy, depreciation, tax for each owner, and selling.
- `calculations/payoff.py`: `finish_in()`, what to pay to finish in a chosen number of years, and `standing()`, the loan today
  at today's rate.
- `calculations/reality.py`: `reality()`, one ordinary year at today's rent, rate, costs and rules. `data/rules.json` holds the rent rules,
  the lenders' test and the published rates.
- `calculations/tracker.py` (statement), `refinance.py` (offers), `export.py` (Excel), `reference.py` with `data/*.json`.
- `models/property.py`: request validation. `routes/property.py`: the five endpoints.

Frontend, `frontend/`:

- `app/page.tsx`: saved properties, recalculation and the views, chosen by `?view=`. No amounts go in the address.
- `components/DataControls.tsx`: refresh and reset, at the foot of every view. `components/InputPanel.tsx` with `LoanInputs`, `CostInputs`, `TaxInputs`, built from the controls in `Fields.tsx`.
- `components/views/`: one file a view. `ReportTable.tsx` draws every table from the columns in `lib/columns.ts`.
- `lib/api.ts`: types and fetch. `lib/scenarios.ts`: browser storage and files. `lib/paste.ts`: reads pasted numbers,
  bills, statements and depreciation reports. `lib/format.ts`: cents to dollars. `lib/settlement.ts`: checks a
  settlement statement, which is saved with the property and never sent to the API. `lib/whatif.ts`: a trial on top of a copy. `lib/quick.ts`: the reality check's
  few answers, kept in the ordinary saved property.

The page recalculates 150 ms after any change through `POST /api/property/analyse`. The browser calls `/api`
on its own origin: nginx proxies it in production and the rewrite in `next.config.ts` covers everything else
(override with `BACKEND_URL`). There is no public API URL variable.

## Rules

- **Money is integer cents** in the API and engine, in fields named `*_cents`. Dollars exist only in
  `lib/format.ts`, `lib/paste.ts`, `Fields.tsx` and exported files. Unknown field names are rejected, so an old dollar payload fails with 422.
- **Facts and guesses stay apart.** `reality()` never uses a growth rate, and `check_reality()` proves it. The law shows there as a limit, never
  as income. Future rates and payments the user is only trying go on "Pay it off sooner" (`?view=what-if`), through `withTrial()`. That view
  never changes the saved property.
- `tax_rate`, when set, replaces `other_income_cents` for that owner. New properties start with a rate, and saved ones keep their income.
- Rates are decimals in the API (0.065) and percentages on screen. Months are 1-based.
- The required repayment is set at the start and at each rate change, from the balance owed that day. Extras between
  changes don't alter it, so they shorten the loan. Never recalculate it from the reduced balance each month.
- `data/rules.json` needs checking every quarter against the source beside each rule. A test fails after 200 days.
- The first screen asks as little as it can. A new question there needs a very good reason; everything else goes under All details.
- `LAND_TAX` needs updating every year from the linked revenue office pages. It covers an individual resident owner
  only. `tests/test_engine.py` pins the band edges.
- `years` in the API are years of ownership, before tax. `tax_years` run July to June and are after tax. Don't mix them.
- A tax year's `loan_balance_cents`, value and sale are for 30 June. Its cash flow covers whole months of ownership, so the sale adds
  back July's repayment as `not_paid_cents`.
- Real amounts go through `with_actuals()`. Only a whole tax year that has ended changes later years.
- A change to the shape of `AnalysisRequest` needs a default in `lib/defaults.ts`, or saved properties stop loading. Update `docs/USER_GUIDE.md` when a view or an input changes.
- The checkout is public: test figures are made up. Never commit a real statement, address or the workbook.
- Tax rules follow Act No. 49 of 2026. Established homes contracted after 12 May 2026 can't offset losses against wages from
  1 July 2027; new builds can. Gains split at 1 July 2027: 50% discount before, indexation and a 30% minimum after.
- `tax.py` needs updating every July. `tests/test_tax.py` pins it to the government's worked examples.
- Fixtures already in an established home can't be depreciated. ACT stamp duty is deductible; other states' goes to the cost base.
- Dwelling costs are indicative defaults that the user overrides.
- Excel functions map to numpy-financial (`PMT` to `npf.pmt`, `RATE` to `npf.rate`).

## Dependency limits (December 2026)

- ESLint stays on 9: `eslint-plugin-react`, used by `eslint-config-next`, doesn't support 10.
- TypeScript stays on 6.0: `typescript-eslint` requires below 6.1.
- `@types/node` follows the installed Node version (24).
- No `overrides` and no `--legacy-peer-deps`.
