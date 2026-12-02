# Copilot Instructions

## Build, test, and lint commands

```bash
npm start
npm run build
npm test
CI=true npm test -- --watchAll=false
npm test mortgage.test
npm test -- --testNamePattern="calculates LVR"
```

- `npm start` runs the React dev server on `http://localhost:3000`.
- `npm run build` creates the production bundle in `build/`.
- `npm test` runs Jest in watch mode.
- `CI=true npm test -- --watchAll=false` runs the full test suite once for CI/non-interactive use.
- `npm test mortgage.test` runs a single test file.
- `npm test -- --testNamePattern="calculates LVR"` runs tests matching a specific test name.
- There is no standalone lint script; ESLint is provided by `react-scripts` and runs during `npm test` and `npm run build`.

## High-level architecture

- This repository is a **frontend-only React SPA**. The current runtime has **no backend, API, or database**; all mortgage calculations run in the browser.
- `src/index.js` mounts a single `App` component and imports the global Tailwind-backed stylesheet from `src/index.css`.
- `src/App.js` is the stateful UI shell. It owns all form inputs, derives LVR/LMI/stamp duty values with `useMemo`, calls the amortization engine, and renders both the summary panel and the Recharts balance chart.
- `src/utils/mortgage.js` is the core calculation module. It exports the repayment-frequency map, AUD formatter, LVR/LMI helpers, stamp-duty rules, repayment formula, and the amortization schedule generator that drives both summary totals and chart data.
- `src/config/features.js` contains static feature flags. These flags do not just hide UI sections; `App.js` also uses them to decide whether offset and extra-repayment values are passed into the calculator.
- `src/setupTests.js` only loads jest-dom matchers. Do not add a `ResizeObserver` mock: Recharts 3 measures `clientWidth` (0 in jsdom) when one exists and warns about zero-size charts.
- `scripts/deploy.sh` is the deployment path for static hosting: `npm ci` -> tests in CI mode -> production build -> copy `build/` into the target directory.
- `docs/architecture/system-architecture.md`, `docs/architecture/database-schema.md`, and `docs/gap-analysis.md` describe roadmap and future-state backend/persistence ideas. Treat them as planning documents, not current runtime architecture.

## Key conventions

- Keep mortgage math in `src/utils/mortgage.js` pure and reusable. UI code should consume exported helpers and returned summary/schedule data rather than duplicating formulas in components.
- Use `formatAud()` for money shown in the UI. The app is explicitly AUD-focused.
- Supported repayment frequencies are shared across UI and engine. If a new frequency is introduced, update the frequency map in `src/utils/mortgage.js`, the label mapping in `src/App.js`, and the related tests.
- Supported stamp-duty states in the current UI are only `NSW`, `VIC`, and `QLD`. Do not assume nationwide coverage without extending both the rules and the state selector.
- Feature toggles are build-time booleans, not runtime config. When changing toggle behavior, update both the rendering logic in `App.js` and the toggle-focused tests in `src/App.test.js` / `src/App.toggles.test.js`.
- Recharts 3 skips measuring when `ResizeObserver` is undefined (jsdom), so chart tests need no mock; adding one reintroduces zero-size warnings.
