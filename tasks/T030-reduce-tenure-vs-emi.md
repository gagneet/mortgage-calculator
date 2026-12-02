# T030 — Lump-sum prepayment: reduce term vs reduce repayment

Status: todo · Priority: P2 · Research §3 (must-have for India, common in AU)

## Acceptance tests (write first)
- [ ] `calculateAmortization({ lumpSums: [{ period, amount }], afterPrepayment: 'reduceTerm' | 'reduceRepayment' })`.
- [ ] With `reduceTerm`, the repayment is unchanged and there are fewer periods. With `reduceRepayment`, the repayment is recalculated over the remaining term and the period count is unchanged.
- [ ] With an empty `lumpSums`, results are identical to today's.
