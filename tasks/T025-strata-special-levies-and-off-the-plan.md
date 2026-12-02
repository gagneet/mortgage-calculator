# T025 — Strata extras: special levies, VIC off-the-plan duty

Status: todo · Priority: P2 · Area: `src/utils/mortgage.js`, `src/App.js` · Research §2

## Acceptance tests (write first)
- [ ] An optional one-off "special levy" input appears for strata types and adds to upfront or first-year costs.
- [ ] `estimateStampDuty(value, 'VIC', { offThePlan: true, constructionShare })` applies the VIC concession for strata apartments, units and townhouses (contracts before the concession end date). Check the end date and formula with SRO VIC first, because it is pending legislation.
- [ ] The small-apartment lending warning (done) also warns when LVR > 80%: "LMI may be unavailable".

## Done already (2026-12-02)
Property type select (house / apartment / townhouse / villa), type-based defaults for levies, rates and insurance, true cost per period, the < 50 m² warning, and the building value share passed to the Monte Carlo depreciation.
