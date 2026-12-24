# T143: Let the tax view use the interest the bank reports

Status: done · Priority: P1 · Type: Missing · Area: `returns.py`, `ledger.py` `interest_by_accrual`, `TaxView.tsx`, `TrackView.tsx`

## What's wrong
The tax view splits interest at 30 June by days. A lender's yearly interest summary, which most people give their accountant, counts interest when it is charged. The two differ by most of a month's interest in the first year and a little each year after that. Nothing on the page explains it, so the figure looks wrong.

## Acceptance tests (write first)
- [x] Tax settings: "Count interest: as charged by the bank / as it builds up", with "as charged" as the default for a loan with a statement.
- [x] As charged: the deduction for a tax year equals the statement's interest rows dated 1 July to 30 June, to the cent.
- [x] Optional "Interest on the bank's summary" for each tax year. A difference over $1 is shown with the reason, such as a missing row.
- [x] Switching the method never drops or repeats interest over the life of the loan.

## Implementation
1. `interest_by_accrual` already returns the charged amounts when `daily` is false. Pass the choice instead of tying it to daily interest.
2. Store `loans[].bank_interest: {tax_year: cents}` and compare it in `/reconcile`.
3. Explain it in one line beside the choice. Don't advise which to use. Suggest asking an accountant.

## As built
`interest_by_accrual` grouped a 4 July charge with the year that ended in June, so charged interest has its own function, `interest_by_charge`. It uses the bank's dates where there is a statement and due dates after that. `interest_method: null` picks "as charged" for a loan with a statement and leaves other loans as they were.
