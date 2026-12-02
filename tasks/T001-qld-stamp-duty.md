# T001 — QLD stamp duty schedule is wrong

Status: done (2026-12-02) · Priority: P0 · Area: `src/utils/mortgage.js` (`STATE_STAMP_DUTY_RULES.QLD`)

## Problem
The QLD transfer duty brackets (general rate) are wrong in three places:

| Bracket | Code | QLD Revenue Office schedule |
|---|---|---|
| $0–$5,000 | 1.5% | **nil** |
| $5,001–$75,000 | 1.5% of the whole amount from $0 | $1.50 per $100 over $5,000 |
| $75,001–$540,000 | base **$0** + 3.5% | base **$1,050** + 3.5% |
| $540,001–$1,000,000 | $17,325 + 4.5% | $17,325 + 4.5% ✓ |
| > $1,000,000 | base **$37,825** + 5.75% | base **$38,025** + 5.75% |

Evidence: `estimateStampDuty(500000, 'QLD')` returns **$14,875**. The schedule gives **$15,925**.
The test at `src/utils/mortgage.test.js:110` asserts the wrong $37,825 base, so update that test first.

Note: `docs/gap-analysis.md §2.1` proposes a 0.75% first bracket and a $562.50 base. Both figures are also wrong (see T021).

## Acceptance tests (write first)
- [x] `estimateStampDuty(5000,'QLD') === 0`
- [x] `estimateStampDuty(75000,'QLD') === 1050`
- [x] `estimateStampDuty(500000,'QLD') === 15925`
- [x] `estimateStampDuty(540000,'QLD') === 17325`
- [x] `estimateStampDuty(1000000,'QLD') === 38025`
- [x] `estimateStampDuty(1200000,'QLD') === 49525`
- [x] Brackets are continuous: duty at each threshold `t` is within $1 of the duty at `t + 1`. Write this as one generic test that runs over every state.

## Implementation notes
- Add a `{ upto: 5000, base: 0, rate: 0 }` tier. Fix the bases.
- Check the figures against the current QLD Revenue Office page before merging. Thresholds change from time to time; record the source URL and date in a code comment.
- Home and first-home concessions are out of scope (T015).
