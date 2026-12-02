# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm start                          # Dev server at localhost:3000
npm run build                      # Production bundle → /build
npm test                           # Jest in watch mode
CI=true npm test -- --watchAll=false  # Run all tests once (non-interactive)
npm test mortgage.test             # Run a single test file
npm test -- --testNamePattern="calculates LVR"  # Run tests matching a name
```

Linting is enforced by ESLint via `react-scripts` (extends `react-app` and `react-app/jest`); it runs implicitly during `build` and `test`.

Deployment: `scripts/deploy.sh` runs `npm ci` → tests (CI mode) → build → copies to target directory.

## Architecture

This is a **frontend-only React SPA** — all mortgage calculations happen client-side with no backend or persistence layer.

### Calculation engine: `src/utils/mortgage.js`

The core financial logic lives here:
- `calculateAmortization(inputs)`: the schedule engine (frequency, interest basis, accelerated, offset, extra). Helpers: `calculateRepayment`, `calculateLvr`, `estimateLmi`, `estimateStampDuty`, `calculateOwnershipCosts`, `formatAud`
- Repayment frequencies: **monthly** (12/yr), **fortnightly** (26/yr), **weekly** (52/yr) via a `periodsPerYear` map
- **LVR/LMI**: LVR = loan / property value; LMI is estimated when LVR > 80%
- **Stamp duty**: tiered bracket rules for NSW, VIC, and QLD; no stamp duty for other states
- **Offset account**: reduces the principal used for interest calculation each period
- **Extra repayments**: added on top of the minimum repayment each period; shortens loan term
- Amortization schedule is returned as an array for the balance chart

### UI: `src/App.js`

Single component that renders the input form, calls `calculateMortgage`, displays summary metrics, and renders the amortization balance chart (Recharts `LineChart`).

### Feature flags: `src/config/features.js`

Static boolean flags that control which UI sections are visible (`showOffsetAccount`, `showExtraRepayment`, `showUpfrontCosts`). Toggle these to enable/disable features without changing App.js.

### Property Monte Carlo: `src/modules/property-monte-carlo/`

A self-contained module, so it can be extracted later. The core (`index.js`, `simulate.js`, `model.js`, `finance.js`, `rng.js`, `defaults.js`) must not import anything outside its folder; a test enforces this. `MonteCarloPanel.js` is the optional React UI, mounted in `App.js` behind `featureToggles.showMonteCarlo`. `python/` is the reference implementation. `golden.fixture.json` pins JS↔Python parity; regenerate it with `python/make_golden.py` after changing the Python model. See the module README.

### Tests

- `src/utils/mortgage.test.js` — unit tests for the calculation engine (LVR/LMI, stamp duty, repayment amounts, offset + extra repayment scenarios)
- `src/App.test.js` — smoke test for component rendering
- `src/setupTests.js` — loads jest-dom matchers. No `ResizeObserver` mock: Recharts 3 keeps its initial size when none exists, which keeps chart warnings out of tests

## Key domain concepts

- **LVR** (Loan-to-Value Ratio): loan amount ÷ property value; LMI typically applies above 80%
- **LMI** (Lenders Mortgage Insurance): protects the lender, paid by borrower when LVR > 80%
- **Offset account**: a linked account whose balance offsets the loan principal for interest purposes
- **Accelerated fortnightly** (half the monthly repayment every fortnight, `accelerated: true`) adds about one extra monthly repayment a year, and that is where the fortnightly saving comes from. True fortnightly amortisation (the default) saves almost nothing.
- **Interest basis** (`interestBasis`: daily / weekly / monthly reducing): interest accrues at rate/365 on the balance as last re-read by the lender. AU lenders use daily. The UI defaults to daily; omitting it in the engine keeps the per-period model used by older tests.
- **Property type** (`PROPERTY_TYPES`: house / apartment / townhouse / villa) sets default strata levies, council rates and building insurance. These feed the true cost per period and the Monte Carlo costs.
- All monetary values are in AUD; use `formatAud()` (from `src/utils/mortgage.js`) for display

## Documentation

- `docs/gap-analysis.md` — current state findings and planned improvements
- `docs/architecture/system-architecture.md` — current frontend-only architecture and proposed API + PostgreSQL backend
- `docs/architecture/database-schema.md` — proposed schema for persisting user scenarios and results
