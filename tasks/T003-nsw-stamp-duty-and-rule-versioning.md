# T003 — NSW thresholds are stale, and duty rules have no effective dates

Status: todo · Priority: P1 · Area: `src/utils/mortgage.js`

## Problem
NSW indexes its transfer-duty thresholds every 1 July. The code's top-bracket base is **$48,909**; the base consistent with its own thresholds is **$49,069** (10,909 + 4.5% × 848,000).
Evidence: `estimateStampDuty(1500000,'NSW')` returns **$64,749**; the base implied by the code's own thresholds gives **$64,909**. The test at `mortgage.test.js:86` asserts the wrong base.
NSW also has a premium bracket (7% above roughly $3.6M) that the code does not model.
None of the rule tables says which financial year it applies to, so figures go stale with no warning.

## Acceptance tests (write first)
- [ ] For every state, each tier's `base` equals the duty at the end of the tier below it (generic continuity test, shared with T001).
- [ ] NSW premium bracket: duty above the premium threshold uses 7% marginal.
- [ ] `STAMP_DUTY_RULES_EFFECTIVE` (or a similar exported constant) names the date and source for each state. The UI shows that date beside the estimate.

## Implementation notes
- Before coding, get the current thresholds from Revenue NSW.
- Do not build a versioned rules database (that is the Phase 4 backend in `docs/`). An "as at" constant is enough until historical calculations are needed.
