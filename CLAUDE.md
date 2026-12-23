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
- API docs: `http://localhost:8000/docs` (Swagger UI)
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

This working directory IS production: systemd runs `property-frontend` (port 3010) and `property-backend`
(port 8001) from it. Don't build or run `npm ci` here casually; test in a copy. `./deploy.sh` installs, checks,
builds and restarts both services (needs sudo). Service and nginx setup is in README.md.

## Architecture

- `backend/app/calculations/loan.py`: amortisation, summaries, rate including fees.
- `backend/app/calculations/property.py`: `DWELLINGS` (typical costs), `LAND_TAX` (state scales), `analyse()`.
- `backend/app/calculations/tax.py`: stamp duty, income tax, loss quarantining, capital gains tax. Rules only.
- `backend/app/calculations/returns.py`: `after_tax()`, by tax year: cash to buy, depreciation, tax, and selling in any year.
- `backend/app/models/property.py`: request validation. `backend/app/routes/property.py`: the two endpoints.
- `frontend/lib/api.ts`: types and fetch. `frontend/lib/format.ts`: cents to dollars.
- `frontend/components/Fields.tsx`: the text box + slider and dropdown controls used everywhere.
- `frontend/components/InputPanel.tsx`, `RentLedger.tsx`, `Charts.tsx`, `Returns.tsx` (after tax and selling),
  `Table.tsx`, `Results.tsx`: the page.

The page recalculates 150 ms after any change through one `POST /api/property/analyse`. The browser calls `/api`
on its own origin: nginx proxies it in production and the rewrite in `next.config.ts` covers everything else
(override with `BACKEND_URL`). There is no public API URL variable.

## Rules

- **Money is integer cents** in the API and engine, in fields named `*_cents`. Dollars exist only in
  `lib/format.ts` and `Fields.tsx`. Unknown field names are rejected, so an old dollar payload fails with 422.
- Rates are decimals in the API (0.065) and percentages on screen. Months are 1-based.
- The required repayment is set at the start and at each rate change, ignoring extras. Extras go on top, so they
  shorten the loan. Never recalculate the repayment from the reduced balance each month.
- `LAND_TAX` needs updating every year from the linked revenue office pages. It covers an individual resident owner
  only. `tests/test_engine.py` pins the band edges.
- `years` in the API are loan years, before tax. `tax_years` run July to June and are after tax. Don't mix them.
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
