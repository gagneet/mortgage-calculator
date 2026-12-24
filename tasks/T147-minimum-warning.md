# T147: Warn when the bank's minimum passes what you pay

Status: todo · Priority: P1 · Type: Missing · Area: `Overview.tsx`, `LoanView.tsx`, `TrackView.tsx`. Needs T135

## What's wrong
After rate rises the new minimum can overtake a held repayment. The projection quietly raises the repayment and the user isn't told that their direct debit will change. A related message is also misleading: when a statement is missing a same-day extra payment, the tracker says a redraw "didn't happen".

## Acceptance tests (write first)
- [ ] Overview, when the required repayment in the next 12 months exceeds what is paid now: "At 7.5% the minimum is about $3,377 a month. You pay $3,200." (T135 example, month 25.)
- [ ] It says the lender confirms the amount and the date.
- [ ] A `minimums: [{date, amount_cents}]` list takes the lender's own figures, which win over the estimate from that date.
- [ ] The tracker message becomes: "The bank's interest doesn't show the redraw on 5 May. Either it didn't happen or a payment of about the same size is missing." 
- [ ] With the missing payment added, the message goes away.

## Implementation
1. Compare `months.required_cents` with the repayment in force today.
2. Feed `minimums` into `amortise` where `required` is set.
3. `ignored_redraws` in `reconcile` is right. Only the wording in `TrackView.tsx` changes.
