# Reference loan engine

A tested sketch for T101, T102, T106, T108, T114 and T115, which all change `amortise`. Port it into `backend/app/calculations/loan.py` a task at a time.

| Check | Result |
|---|---|
| Same rows as today's `amortise`, 300 random loans using today's inputs | No differences |
| `tests.test_engine` and `tests.test_tax` with this version swapped in | Pass |
| Every reference figure in those tasks | Match |
| Rate changes and lump sums set after the loan ends | Ignored, as today |
| A 28-year workbook loan with daily interest, rate changes by date and lump sums | Same final month. Yearly interest and principal within $5, balance within $66 |

Known gaps: dated redraws aren't capped (T102), the offset can't grow (T115), and a daily loan that runs its full term needs a check that it ends at zero (T106).

```python
"""Reference loan engine. Money is integer cents, rates are decimals."""
import math
from bisect import bisect_right

import numpy_financial as npf
from dateutil.relativedelta import relativedelta


def monthly_payment(balance_cents, annual_rate, months):
    if balance_cents <= 0:
        return 0
    return math.ceil(round(-float(npf.pmt(annual_rate / 12, months, balance_cents)), 6))


def amortise(amount_cents, annual_rate, term_months, start, rate_changes=(), extra_monthly_cents=0, *,
             repayment_mode="reset", repayment_cents=0, lump_sums=(), interest_only_months=0,
             offset_cents=0, interest_basis="monthly", funded=None):
    """`start` is the first repayment; `funded` is the day the loan was drawn (default one month earlier).

    rate_changes: {"month" or "date", "rate"}. lump_sums: {"month" or "date", "amount_cents"}, negative for a redraw.
    """
    funded = funded or start - relativedelta(months=1)
    due = [start + relativedelta(months=m) for m in range(term_months)]

    def month_of(event):  # a dated event belongs to the first repayment on or after it
        return event["month"] if event.get("month") else sum(d < event["date"] for d in due) + 1

    # An event after the last repayment has nothing to change.
    rate_changes = [c for c in rate_changes if month_of(c) <= term_months]
    lump_sums = [x for x in lump_sums if month_of(x) <= term_months]

    rates = {month_of(c): c["rate"] for c in rate_changes}
    if len(rates) != len(rate_changes) and interest_basis == "monthly":
        raise ValueError("Two rate changes fall in the same month")
    steps = sorted((c["date"] if c.get("date") else due[c["month"] - 2] if c["month"] > 1 else funded, c["rate"])
                   for c in rate_changes)
    step_days = [d for d, _ in steps]

    def rate_on(day):
        at = bisect_right(step_days, day)
        return steps[at - 1][1] if at else annual_rate

    # A lump sum with a month is paid with that repayment. One with a date is paid that day.
    with_repayment, dated = {}, []
    for lump in lump_sums:
        if lump.get("date"):
            dated.append((lump["date"], lump["amount_cents"]))
        else:
            with_repayment[lump["month"]] = with_repayment.get(lump["month"], 0) + lump["amount_cents"]
    dated.sort()

    rate, balance, scheduled = annual_rate, amount_cents, amount_cents  # `scheduled`: the balance on required repayments only
    required = monthly_payment(amount_cents, rate, term_months) if not interest_only_months else 0
    paying = max(required, repayment_cents)
    previous, rows = funded, []

    for month in range(1, term_months + 1):
        if balance <= 0:
            break
        opening, today = balance, due[month - 1]
        changed = month in rates
        if changed:
            rate = rates[month]
        if month > interest_only_months and (changed or month == interest_only_months + 1 > 1):
            required = monthly_payment(scheduled, rate, term_months - month + 1)
            paying = max(required, paying) if repayment_mode == "hold" else max(required, repayment_cents if month == 1 else 0)

        lump, accrued = 0, 0.0
        paid_now = [x for x in dated if previous <= x[0] < today]
        if interest_basis == "daily":
            cuts = sorted({previous, today, *(d for d, _ in paid_now), *(d for d in step_days if previous < d < today)})
            for a, b in zip(cuts, cuts[1:]):
                for day, amount in paid_now:
                    if day == a:
                        amount = min(amount, balance); balance -= amount; lump += amount
                accrued += max(0, balance - offset_cents) * rate_on(a) * (b - a).days / 365
            interest = round(accrued)
        else:
            for _, amount in paid_now:
                amount = min(amount, balance); balance -= amount; lump += amount
            interest = round(max(0, balance - offset_cents) * rate / 12)

        minimum = interest if month <= interest_only_months else paying
        paid = min(minimum + extra_monthly_cents, balance + interest)
        balance += interest - paid
        shadow_interest = round(scheduled * rate / 12)
        scheduled = max(0, scheduled + shadow_interest - (shadow_interest if month <= interest_only_months else required))
        amount = with_repayment.get(month, 0)
        amount = min(amount, balance) if amount > 0 else -min(-amount, max(0, scheduled - balance))
        balance -= amount; lump += amount
        rows.append({"month": month, "date": today.isoformat(), "annual_rate": rate, "opening_cents": opening,
                     "interest_cents": interest, "principal_cents": paid - interest, "payment_cents": paid,
                     "lump_sum_cents": lump, "required_cents": minimum if month <= interest_only_months else required,
                     "closing_cents": balance})
        previous = today
    return rows
```
