# T141: Rent changes on a date, not once a year

Status: done · Priority: P1 · Type: Missing · Area: `models/property.py` `Income`, `ledger.py` `rent_months`, `CostInputs.tsx`

## What's wrong
Rent is one weekly amount and one growth rate. Real leases change part way through a year and by uneven amounts, so past years never match the agent's summary. Rent is also counted from the first day of the tenancy, while the owner receives and declares it when it's paid.

## Acceptance tests (write first)
- [x] `rent_changes: [{date, weekly_cents}]`. $500 a week paid fortnightly from 1 July 2025 and $504 from the sixth payment: 5 × $1,000 + 21 × $1,008 = **$26,168** for 2025-26.
- [x] Growth applies only after the last dated change, on its anniversary.
- [x] `first_payment_date`: a tenancy that starts on 28 June with the first payment on 1 July puts nothing in the earlier tax year.
- [x] The vacancy setting applies to forecast years, not to years with dated rent.
- [x] Management fees follow the rent received.

## Implementation
1. Mirror `RateChange`: a dated list, sorted, one per day.
2. `rent_months`: walk the payment dates and use the rent in force on each. The fortnightly dates exist already as `so_far`.
3. The control can reuse the rate-change rows from `LoanInputs`.
4. Tenancy law limits increases. Keep the "ACT limit" growth option from T132 and make clear it is an upper limit.

## As built
The example is one payment out. Fortnightly from 1 July 2025 has a 27th payment on 30 June 2026, which makes $27,176. A first payment on 2 July gives the $26,168 above. Both are tested.
