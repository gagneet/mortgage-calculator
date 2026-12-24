# T148: A made-up loan that behaves like a real one

Status: done · Priority: P0 · Type: Test · Area: `backend/tests/fixtures/`, `backend/tests/test_parity.py`. Do with T135

## What's wrong
The parity test passed while the minimum repayment was wrong, because nothing in it combined extras with rate changes and checked the lender's minimum. A real ledger caught five faults the fixtures missed.

## Acceptance tests (write first)
One made-up property in `fixtures/`, never real data, with:

- [x] A contract two years before settlement, a deposit in two parts, a seller's allowance and a borrowed insurance premium.
- [x] 30 months of statement rows: six rate changes both ways, an extra payment mid-month, a same-day payment and redraw, a dishonoured and repeated payment, and weekend dates.
- [x] The minimum at each rate change equals `monthly_payment(balance, rate, months left)`.
- [x] Projected interest without the statement is within 5 cents of the statement in every month without a dishonour.
- [x] Rent that changes in September, two agents, half-yearly then quarterly levies, two special levies and a $0 year.
- [x] 99% and 1% owners with their own schedules, and building work included in the report.
- [x] Every yearly table is the sum of its months, and the Excel export gives the same totals.

## Implementation
1. Generate the rows with a small script in the fixture folder so the figures are reproducible. Use round, obviously invented amounts.
2. These must pass when T135 merges, and may never be marked as expected failures: the minimum at each rate change, the closing balances, and projected interest against the statement.
3. Mark only the checks that need a later task, and name it in the mark: a $0 year (T136), weekend dates and importing the file (T137), work included in the report (T138), changing levies (T140), rent by date (T141), two agents (T144) and owners' schedules (T145). A mark whose check starts to pass should fail the run, so none is left behind.

## As built
`make_real_life.py` writes `real_life.json`, and `tests/test_real_life.py` reads it. A check that waits for a later task goes through `pending()`, which fails the run once that check passes. The deposit in two parts is in the fixture's `settlement` block, which only the page uses (T146).
