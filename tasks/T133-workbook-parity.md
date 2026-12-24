# T133: Test that the reports match a known workbook

Status: todo · Priority: P1 · Type: Test · Area: new `backend/tests/test_parity.py`, `backend/tests/fixtures/`

## What's wrong
Nothing proves the site can reproduce a full workbook. Each task tests its own figure, but the yearly table depends on all of them together.

## Acceptance tests (write first)
- [ ] A made-up property, built in a spreadsheet with standard PMT and daily interest formulas, saved as `parity.json`: inputs and expected yearly rows.
- [ ] Loan balance, interest and principal match within $5 a year. Rent and cost lines match to the dollar.
- [ ] The loan clears in the same month.
- [ ] It covers rate changes by date, a held repayment, two lump sums, daily interest, a June settlement and a cost that starts growing late.
- [ ] `check.sh` and CI run it.

## Implementation
1. The test reads `os.environ.get("PARITY_FILE", "tests/fixtures/parity.json")`.
2. Tests here are plain modules run with `python -m tests.test_x`, so follow that and add it to `check.sh` and CLAUDE.md.
3. Why $5 and not a cent: the workbook rounds nothing, and the engine rounds every charge to a cent, as a bank does.
4. Start it after T101, T102, T106 and T108, with later columns marked as not yet covered.

## Notes
No real figures: the repository is public. A private workbook can be checked with the same test by pointing `PARITY_FILE` at a file outside the repository.
