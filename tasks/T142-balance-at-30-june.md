# T142: Year tables show the July balance as the June one

Status: todo · Priority: P1 · Type: Bug · Area: `returns.py`, `ledger.py`, `lib/columns.ts`

## What's wrong
A month of ownership runs from one repayment to the next and belongs to the tax year it starts in. With repayments on the 4th, the last month of 2024-25 closes on 4 July 2025, so the "2025" balance already has July's repayment taken off. It won't match a bank statement at 30 June. My T104 instructions caused this.

## Acceptance tests (write first)
- [ ] $500,000 at 6%, first repayment 4 July 2024: the 2024-25 balance is **$493,859.85** (after 4 June 2025). Today it is $493,331.39.
- [ ] The same date is used for the balance, equity and LVR in the year table, the charts and the export.
- [ ] "Sell on 30 June" repays the June balance plus interest owed since the last repayment.
- [ ] Interest and principal totals for the year are unchanged, or the heading says which dates they cover.

## Implementation
1. For each tax year take the last month whose end date is on or before 30 June: `np.searchsorted(ends, date(year, 6, 30), side="right") - 1`. Before the first repayment, use the opening balance.
2. Label the column "Owed at 30 June".
3. In the selling calculation, add `accrued_interest` from that repayment to 30 June.
