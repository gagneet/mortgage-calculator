# T154: A facts-only first screen, with as little to enter as possible

**Status:** done · **Priority:** P1 · **Type:** Missing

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

Found in the audit and fixed, with tests in `check_reality_loans()`, `check_reality_costs()` and `lib/lib.test.ts`:

- A part year of real costs stood in for a whole one, and an old yearly amount beat newer bills. Lease renewal fees were left out.
- Split loans with different terms, interest-only months of different lengths, fortnightly payments and a rate change since the last repayment gave the wrong repayment.
- The rent that breaks even ignored letting fees, and depreciation used a part-owned year.
- An owner's payment below the minimum was replaced by the minimum.
- Editing the sentence rebuilt the loan and lost an offset, interest-only period, lender's minimum or contract date. Those properties are now read back only.
- Tasmania needs more than 60 days' notice (section 20 of its Act), and the ACT limit is rounded down.
- On "Pay it off sooner", a trial rate in a month that already had a rate change was refused or ignored, and fortnightly payments were counted 13/12 too high.
