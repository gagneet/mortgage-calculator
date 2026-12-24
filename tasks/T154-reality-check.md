# T154: A facts-only first screen, with as little to enter as possible

**Status:** in-progress · **Priority:** P1 · **Type:** Missing

Every view mixed facts with growth assumptions, and a newcomer met a long form first.

- **Reality check**, now the first view. One sentence holds the questions (`components/Sentence.tsx`, `lib/quick.ts`). `reality()` returns one
  ordinary year at today's rent, rate, costs and tax rules. Nothing grows.
- **Rules by state** in `data/rules.json`: how often rent can rise, the notice, the ACT limit, the lenders' 3 point test and the average rate on
  new investment loans, each with its official source and the day it was checked.
- **An owner's quick answers** become a statement that opens today, so the balance is exact. The amount first borrowed is worked back, so no
  extra payments are claimed.
- A property with a bank statement, dated rents or a split loan is read back in the sentence, and changed under All details.
- The long form stays closed on the two simple views until it's asked for.

Tests: `check_reality()`, which also changes every growth setting and expects no difference, `check_reference()`, and "the sentence" in `lib/lib.test.ts`.

The Canberra rents figure (1.4% to October 2026) was read from a page that republishes the ABS series, because the ABS table couldn't be opened
where this was built. Check it against the ABS before relying on it.
