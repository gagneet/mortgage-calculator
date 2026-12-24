# T156: Savings on "Pay it off sooner" compare unlike plans

Status: done
Priority: P1
Type: Bug

## What was wrong

1. With the rate slider moved, or a dated rate change added, the plan used the new rate but "you'd save" compared it with changing nothing at today's
   rate. A higher rate made the saving look smaller, when it is larger. A lower rate made it look larger.
2. Under "I can pay a bit extra", the finish date table measured "Extra a month" and "Interest saved" from the payment being tried, without saying so.

Payments and finish dates were right.

## As built

- `WhatIfView` also analyses the property with only the trial's rates. The saving and the "If you change nothing" bar use that result.
- `againstNow()` in `lib/whatif.ts` measures every row of the table from today's payment and from changing nothing.
- When the extra still leaves the payment below what the loan needs at that rate, the sentence says so.
- The sentence says "compared with changing nothing at the same rate" when a rate is being tried.

## Tests

- `lib.test.ts` checks `againstNow()`.
- By hand: a higher rate raises the saving, a lower rate reduces it, and both choices show the same table.
