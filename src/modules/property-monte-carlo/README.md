# property-monte-carlo

Monte Carlo model of an Australian investment property: rates, inflation, growth, rent, vacancy, costs, land tax, depreciation, negative gearing, CGT (current rules or a proposed indexation regime), and a comparison against ETFs, cash and super.

It is built to be lifted out of this app:

| Layer | Files | Depends on |
|---|---|---|
| Core (framework-free) | `index.js`, `simulate.js`, `model.js`, `finance.js`, `rng.js`, `defaults.js` | nothing. A test enforces no imports from outside the folder |
| React UI (optional) | `MonteCarloPanel.js` | `react`, `recharts`, the core |
| Python reference | `python/` | numpy, pandas, matplotlib, openpyxl |

## Use

```js
import { runMonteCarlo, EXAMPLE_SCENARIOS } from './modules/property-monte-carlo';

const { summary, yearly, alternatives, results } = runMonteCarlo({
  scenario: { purchasePrice: 900000, lvr: 0.8, weeklyRentStart: 700, city: 'Sydney', policyMode: 'current' },
  runs: 5000,   // default 2000
  seed: 42,     // same seed → same output
});

summary.irr.p50;                 // median IRR
summary.realProfitAfterTax.p10;  // 1-in-10 pessimistic real profit
summary.probRealLoss;            // share of runs with a real loss
yearly[0].propertyValue;         // { p10, p50, p90, mean } per year
```

Every input has a default: `DEFAULT_SCENARIO`, `DEFAULT_CONFIG`, `CITY_ASSUMPTIONS`, `HISTORICAL_ANCHORS` and `ALTERNATIVE_ASSETS`. Override any of them by passing `config`, `cities`, `anchors` or `alternativeAssets`. Use `alternativeAssets: false` to skip the comparison.

```jsx
import MonteCarloPanel from './modules/property-monte-carlo/MonteCarloPanel';
<MonteCarloPanel scenario={{ purchasePrice, lvr, loanTermYears, stampDutyRate, city }} interestRate={0.061} />
```

The host app passes what it already knows. The panel asks only for market, rent, holding period, tax policy, marginal rate and run count.

## Extracting it into its own package

Copy this folder. Add a `package.json` with `react` and `recharts` as peer dependencies (only the panel needs them) and `"main": "index.js"`. The tests in `propertyMonteCarlo.test.js` run under Jest or Vitest unchanged.

## Parity with Python

`golden.fixture.json` holds zero-volatility runs of `python/property_model.py` (2 cases × 3 tax policies). The JS port must reproduce every output field to 4 decimal places. To regenerate after changing the Python model:

```bash
cd python && python make_golden.py   # needs numpy + pandas
```

Stochastic runs match **statistically, not draw for draw**: JS uses a seeded mulberry32 + Box–Muller generator, while Python uses numpy's PCG64.

## Model notes and known simplifications

- **Fixed on 2026-12-02 in both Python and JS:** positive net rental income was never taxed, so positively geared years paid no tax. It is now taxed at the marginal rate after carried-forward losses are used (`totalRentalIncomeTax`).
- **Fixed on 2026-12-02 after code review:** IRR probabilities now exclude paths with no defined IRR (previously counted as "not below 3%"), in Python and JS. Each alternative asset draws from its own stream, keyed by asset name.
- Interest is charged annually on the opening balance, a coarser method than the main calculator's per-period amortisation.
- Capital-works deductions do not reduce the CGT cost base (in reality, Div 43 deductions do).
- In the alternative-asset comparison, the property's total cash contribution is invested in equal annual amounts. The property's contribution is front-loaded (deposit), so the comparison flatters the alternatives slightly.
- The "proposed" policy modes model a hypothetical policy, not current law.
- Market history in `defaults.js` and `python/*.csv` is **placeholder data**. Replace it with RBA, ABS and CoreLogic series before relying on results.
