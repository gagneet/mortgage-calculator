# T137: CommBank's home loan CSV imports as a $0 balance

Status: done · Priority: P0 · Type: Bug · Area: `frontend/lib/paste.ts` `parseStatement`, `backend/app/calculations/tracker.py` `known_months`

## What's wrong
Tested with a real CommBank home loan export:

- **Balance is `"0"` on every line.** The importer trusts it, `reconcile` carries on from the bank's figure, and the loan ends at $0.
- **Rate changes are lost.** They arrive as text with an amount of 0 ("Change in Interest Rate on 13/06/26 to 6.250% Per Annum"), and rows with no amount are skipped without a message.
- **Weekends move payments into the wrong month.** A repayment due Saturday 4 July is listed as Sunday 5 July. `known_months` puts anything after the due date in the next month.
- The file is newest first, so same-day rows arrive in reverse order.

## Acceptance tests (write first)
Use this made-up file:

```csv
"Transaction Date","Description","Amount","Balance"
"05/07/2026","Repayment/payment","3200","0"
"05/07/2026","Interest Charged","-2500","0"
"15/06/2026","Change in Interest Rate on 13/06/26 to 6.250% Per Annum","0","0"
```

- [x] Three rows: a `rate_change` on 2026-06-13 at 0.0625, then interest $2,500, then repayment $3,200.
- [x] `balance_cents` is null on every row, with the note "This file has no balances, so check the last one yourself".
- [x] A file with real balances still uses them, including a final $0 on a loan that was paid off.
- [x] With repayments due on the 4th, the 5 July rows count towards July.
- [x] "We Confirm Changes to Your New Minimum Required Repayment Amount" is listed as a note, not dropped silently.
- [x] A dishonoured payment and its replacement still cancel out.

## Implementation
1. `parseStatement`: after reading, if every balance is 0 or blank, set them all to null and add a note.
2. Match `/interest rate on (\S+) to ([\d.]+)%/i` before the zero-amount check. Use the date in the text, not the posting date, and push `type: "rate_change"`.
3. Same-day order: reverse the file when its dates run newest first, then sort by date with interest before payments.
4. `known_months`: give each row to the nearest due date when it falls up to 3 days after it. Keep the posted date on the row.
5. Show skipped lines and notes in the import preview. `problems` exists already.

## Notes
PDF statements from the same bank do show balances and use the due date, so typed-in rows and imported rows can differ by a day.

## As built
Only interest and repayments move back to the due date. Extra payments, redraws and dishonours count from their own day, because they change the interest from that day. `/reconcile` uses the same rule, so weekend rows aren't marked as wrong interest.
