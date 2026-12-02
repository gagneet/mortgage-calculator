# T011 — LMI model is too coarse

Status: todo · Priority: P2 · Area: `src/utils/mortgage.js` (`estimateLmi`), `src/App.js`

## Problem
1. LMI premium rates depend on both LVR band **and** loan-size band. The code uses LVR alone.
2. LMI premiums attract state stamp duty on the premium (for example NSW 9%, VIC 10%, QLD 9%). The code ignores it.
3. When LMI is capitalised, the financed LVR rises (for example 90% → about 91.4%) and can cross into the next band. The code prices on the base LVR only.
4. LVR > 95% is priced at 4% without comment. Most lenders cap at 95% (with LMI capitalised, about 97%).

## Acceptance tests (write first)
- [ ] `estimateLmi(loan, lvr, { state })` includes duty on the premium. Test one state.
- [ ] Capitalised LVR is reported (`lvrWithLmi`) and the UI shows it.
- [ ] LVR > 95% returns a flag (`exceedsTypicalLimit`) that the UI surfaces as a warning.
- [ ] Loan-size bands: test one LVR value in two loan-size bands and expect different rates.

## Notes
These are indicative figures only; say so in the UI. Do not try to match a specific insurer.
