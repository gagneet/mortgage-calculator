# T021 — Stale and incorrect docs

Status: todo · Priority: P2 · Area: `docs/gap-analysis.md`, `CLAUDE.md`, `README.md`

## Findings
- `docs/gap-analysis.md §2.1`: the "correct" QLD table is wrong (0.75% first bracket, $562.50 base). See T001 for the right schedule.
- `§2.5` (input validation), `§2.7` (sheetjs) and `§2.9` (ARIA) are now done in code. Mark them fixed.
- `§2.10` (pin recharts 2.x) is overtaken: recharts is on 3.11.3 since v2.0.1.
- `§3` coverage table lists gaps that now have tests (LMI tiers, weekly, schedule shape, toggles off). Refresh it.
- CLAUDE.md mentions `calculateMortgage(inputs)`, which does not exist. The exports are `calculateAmortization`, `calculateRepayment`, `calculateLvr`, `estimateLmi` and `estimateStampDuty`. It also says `formatAud()` is defined in `App.js`; it is in `utils/mortgage.js`.
- The fortnightly-saving claim: see T012.

## Acceptance
- [ ] Each statement in CLAUDE.md about function names can be checked with `grep -n "export const" src/utils/mortgage.js`.
- [ ] Either fold `gap-analysis.md` into this `tasks/` backlog, or reduce it to a dated snapshot with a pointer here.
