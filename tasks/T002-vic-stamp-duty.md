# T002 — VIC $960k–$2M bracket uses a marginal rate

Status: done (2026-12-02) · Priority: P0 · Area: `src/utils/mortgage.js` (`STATE_STAMP_DUTY_RULES.VIC`, `estimateStampDuty`)

## Problem
In VIC, a property valued between $960,000 and $2,000,000 pays **5.5% of the whole dutiable value**, not 5.5% of the part above $960k.
The code models this bracket as `base 52,670 + 5.5% marginal`. The top bracket base should be **$110,000** (5.5% × $2M); the code has $109,670.

Evidence: `estimateStampDuty(1500000,'VIC')` returns **$82,370**. Expected: **$82,500**.

## Acceptance tests (write first)
- [x] `estimateStampDuty(960001,'VIC')` ≈ `52800.06` (5.5% × value)
- [x] `estimateStampDuty(1500000,'VIC') === 82500`
- [x] `estimateStampDuty(2000000,'VIC') === 110000`
- [x] `estimateStampDuty(2500000,'VIC') === 142500` (110,000 + 6.5% × 500,000)
- [x] Existing lower-bracket tests still pass.

## Implementation notes
- Smallest change: allow a tier to carry `flat: true`, meaning `rate × value` with no base. Handle it with one branch in `estimateStampDuty`.
- The VIC PPR and first-home concessions are T015.

## Outcome
The bracket is genuinely discontinuous at $960k (about +$130), because the law applies 5.5% to the whole value. The continuity test leaves that threshold out on purpose.
