# @featuretrace:property-analysis — loan repayments, interest and payoff date
# Layer: domain
# Data flow: analyse() -> amortise() -> summarise()
# Related: backend/app/calculations/property.py, backend/app/calculations/tracker.py, backend/tests/test_loan.py
"""Loan amortisation. All money is integer cents; rates are decimals (0.065 = 6.5%).

A period runs from one monthly repayment to the next. An event (a rate change or a lump sum) has either a loan
month, or a date that belongs to the first repayment on or after it. Lump sums are negative for a redraw.
"""
import calendar
import math
from bisect import bisect_left, bisect_right
from datetime import date, timedelta
from functools import lru_cache
from typing import Iterable, Mapping, Optional, Sequence

import numpy_financial as npf

INSTALMENTS = {"monthly": (1, 12), "fortnightly": (2, 26), "weekly": (4, 52)}  # (share of a month, a year)


def monthly_payment(balance_cents: int, annual_rate: float, months: int) -> int:
    """Excel PMT, rounded up so the loan is never left with a balloon at the end."""
    if balance_cents <= 0:
        return 0
    return math.ceil(round(-float(npf.pmt(annual_rate / 12, months, balance_cents)), 6))


@lru_cache(maxsize=64)
def due_dates(start: date, months: int) -> tuple[date, ...]:
    """The same day of each month from `start`, or the month's last day when it is shorter."""
    out = []
    for step in range(months):
        year, month = divmod(start.year * 12 + start.month - 1 + step, 12)
        out.append(date(year, month + 1, start.day if start.day <= 28 else min(start.day, calendar.monthrange(year, month + 1)[1])))
    return tuple(out)


def month_before(day: date) -> date:
    """The day one month earlier: when a loan was drawn if only its first repayment is known."""
    year, month = divmod(day.year * 12 + day.month - 2, 12)
    return date(year, month + 1, min(day.day, calendar.monthrange(year, month + 1)[1]))


def june_before(day: date) -> date:
    """The last 30 June before a day."""
    june = date(day.year, 6, 30)
    return june if june < day else date(day.year - 1, 6, 30)


def month_of(event: Mapping, due: Sequence[date]) -> int:
    """The loan month an event belongs to. One past the last month when it falls after the loan ends."""
    return event["month"] if event.get("month") else bisect_left(due, event["date"]) + 1


def accrued_interest(balance_cents: int, annual_rate: float, start: date, end: date) -> float:
    """Daily interest from `start` up to, but not including, `end`. Lenders divide by 365 even in leap years."""
    return max(0, balance_cents) * annual_rate * (end - start).days / 365


def amortise(
    amount_cents: int,
    annual_rate: float,
    term_months: int,
    start: date,
    rate_changes: Iterable[Mapping] = (),
    extra_monthly_cents: int = 0,
    *,
    repayment_mode: str = "reset",
    repayment_cents: int = 0,
    lump_sums: Iterable[Mapping] = (),
    interest_only_months: int = 0,
    offset_cents: int = 0,
    offset_monthly_cents: int = 0,
    interest_basis: str = "monthly",
    frequency: str = "monthly",
    accelerated: bool = True,
    funded: Optional[date] = None,
    minimums: Iterable[Mapping] = (),
    pay_changes: Iterable[Mapping] = (),
    known: Optional[Mapping[int, Mapping]] = None,
) -> list[dict]:
    """Month-by-month schedule from the first repayment on `start`; the loan is drawn on `funded`.

    The required repayment is set at the start, at each rate change and when interest-only ends, from the balance
    owed then, as a lender does. Extras between changes don't alter it, so they shorten the loan.
    `minimums` are the lender's own figures, by date, and win over the worked out ones until the next change. One that
    is more than 1% too low to clear the loan on time lasts one repayment, because the lender has to raise it.
    `pay_changes` are what the owner chooses to pay in all from a date, never less than the minimum. They replace the monthly extra.
    "hold" keeps the repayment up when the required one falls. `known` holds months that have already happened,
    from the bank statement; they are used as they are and the projection carries on from their balance. A known
    month with only a closing balance is projected, then corrected to it.
    """
    due = due_dates(start, term_months)
    funded = funded or month_before(start)
    known = known or {}
    daily = interest_basis == "daily" or frequency != "monthly"
    share, a_year = INSTALMENTS[frequency]

    # An event after the last repayment has nothing to change.
    changes = [c for c in rate_changes if month_of(c, due) <= term_months]
    rates = {month_of(c, due): c["rate"] for c in sorted(changes, key=lambda c: c.get("date") or date.min)}
    told = {month_of(m, due): m["amount_cents"] for m in sorted(minimums, key=lambda m: m["date"])}
    wanted = {month_of(p, due): p["amount_cents"] for p in sorted(pay_changes, key=lambda p: p["date"])}
    steps = sorted((c["date"] if c.get("date") else (due[c["month"] - 2] if c["month"] > 1 else funded), c["rate"]) for c in changes)
    step_days = [day for day, _ in steps]

    # A lump sum with a month is paid with that repayment. One with a date is paid that day.
    with_repayment: dict[int, int] = {}
    dated: list[tuple[date, int]] = []
    for lump_sum in lump_sums:
        if month_of(lump_sum, due) > term_months:
            continue
        if lump_sum.get("date"):
            dated.append((max(lump_sum["date"], funded), lump_sum["amount_cents"]))
        else:
            with_repayment[lump_sum["month"]] = with_repayment.get(lump_sum["month"], 0) + lump_sum["amount_cents"]
    dated.sort()

    rate, balance, offset = annual_rate, amount_cents, offset_cents
    scheduled = amount_cents  # the balance if only the required repayments were ever made
    required = 0 if interest_only_months else monthly_payment(amount_cents, rate, term_months)
    planned = required  # what `scheduled` is paid down by: the repayment if nothing extra had been paid
    paying = max(required, repayment_cents)
    chosen = paying  # what is regularly paid a month, from the statement's months
    picked = 0  # the latest of `pay_changes`, which is also paid during interest-only
    short = False  # the lender's own figure is too low to finish on time, so it can't last
    previous, next_instalment = funded, funded
    rows: list[dict] = []

    def capped(amount: int) -> int:
        """A payment stops at zero, and a redraw can't take the balance above the scheduled one."""
        return min(amount, balance) if amount > 0 else -min(-amount, max(0, scheduled - balance))

    for month, today in enumerate(due, 1):
        if balance <= 0 and month not in known:
            break
        opening = balance
        interest_only = month <= interest_only_months
        if month in rates:
            rate = rates[month]
        if short and month not in rates and month not in told:
            required, short = monthly_payment(balance, rate, term_months - month + 1), False
            paying = max(paying, required)
        if not interest_only and (month in rates or month in told or month == interest_only_months + 1 > 1):
            left, short = term_months - month + 1, False
            if month in rates or month == interest_only_months + 1 > 1:
                required, planned = monthly_payment(balance, rate, left), monthly_payment(scheduled, rate, left)
            if month in told and month - 1 in known and month not in rates:
                # The estimate had already moved `paying` up, before the lender changed anything.
                paying = max(min(paying, chosen), repayment_cents)
            if month in told:
                full, required = monthly_payment(balance, rate, left), told[month]
                short = required < full * 0.99
            held = paying if repayment_mode == "hold" else 0
            paying = max(required, held, repayment_cents if month == interest_only_months + 1 else 0)

        if month in wanted:
            picked = repayment_cents = wanted[month]  # what the owner chose, from now on
            repayment_mode, extra_monthly_cents = "hold", 0
            paying = max(required, repayment_cents)

        lump = paid = by_june = 0  # by_june: paid since the last repayment and on or before 30 June
        june = june_before(today)
        fact = known.get(month)
        if fact and "interest_cents" in fact:
            interest, paid, balance = fact["interest_cents"], fact["payment_cents"], fact["closing_cents"]
            lump = opening + interest - paid - balance  # whatever else moved the balance
            instalments = fact.get("instalments", 1)
            if instalments and paid > 0:
                each = paid / instalments
                chosen = fact.get("regular_cents", paid) if frequency == "monthly" else round(each * share if accelerated else each * a_year / 12)
            by_june = fact.get("by_june_cents", 0)
            while next_instalment < today:
                next_instalment += timedelta(days=364 // a_year)
        else:
            paid_now = [event for event in dated if previous <= event[0] < today]
            instalments = 0
            if daily:
                split = frequency != "monthly" and not interest_only
                each = 0
                if split:
                    # Accelerated: half or a quarter of a month each time, so a month's worth more in a year.
                    each = math.ceil((paying + extra_monthly_cents) / share if accelerated else (paying + extra_monthly_cents) * 12 / a_year)
                cuts = {previous, today, *(day for day, _ in paid_now), *(day for day in step_days if previous < day < today)}
                instalment_days = []
                while split and next_instalment + timedelta(days=364 // a_year) <= today:
                    next_instalment += timedelta(days=364 // a_year)
                    if next_instalment > previous:
                        instalment_days.append(next_instalment)
                days = sorted(cuts.union(instalment_days))
                accrued = 0.0
                for index, day in enumerate(days):
                    if day in instalment_days:
                        part = max(0, min(each, balance + round(accrued)))
                        if part:
                            balance, paid, instalments = balance - part, paid + part, instalments + 1
                            by_june += part if day <= june else 0
                    if day == today:
                        break
                    for when, amount in paid_now:
                        if when == day:
                            amount = capped(amount)
                            balance, lump = balance - amount, lump + amount
                            by_june += amount if day <= june else 0
                    at = bisect_right(step_days, day)
                    accrued += accrued_interest(balance - offset, steps[at - 1][1] if at else annual_rate, day, days[index + 1])
                interest = round(accrued)  # charged once a month, so rounded once a month
                balance += interest
            else:
                split = False
                for when, amount in paid_now:
                    amount = capped(amount)
                    balance, lump = balance - amount, lump + amount
                    by_june += amount if when <= june else 0
                interest = round(max(0, balance - offset) * rate / 12)
                balance += interest
            if not split:
                due_now = (max(interest, picked) if interest_only else paying) + extra_monthly_cents
                paid, instalments = min(due_now, balance), 1
                balance -= paid
            if month == term_months and balance > 0:  # daily interest never lands on zero by itself
                paid, balance = paid + balance, 0

        scheduled_interest = round(scheduled * rate / 12)
        scheduled = max(0, scheduled + scheduled_interest - (scheduled_interest if interest_only else planned))
        if month in with_repayment and not fact:
            amount = capped(with_repayment[month])
            balance, lump = balance - amount, lump + amount
        if fact and "interest_cents" not in fact:
            balance, lump = fact["closing_cents"], lump + balance - fact["closing_cents"]
        if fact and month + 1 not in known and balance > scheduled + planned / 4:
            # Behind by more than daily interest explains, so the rest has to be repaid in the months that are left.
            scheduled = balance
            if not interest_only and month < term_months:
                required = planned = monthly_payment(balance, rate, term_months - month)
                paying = max(paying, required)
        offset += offset_monthly_cents
        rows.append({
            "month": month,
            "date": today.isoformat(),
            "annual_rate": rate,
            "opening_cents": opening,
            "interest_cents": interest,
            "principal_cents": paid - interest,
            "payment_cents": paid,
            "lump_sum_cents": lump,
            "by_june_cents": by_june if june >= previous else 0,
            "required_cents": round(opening * rate / 12) if interest_only else required,
            "paying_cents": (max(interest, picked) if interest_only else paying) + extra_monthly_cents,
            "chosen_cents": chosen if fact else (max(interest, picked) if interest_only else paying) + extra_monthly_cents,
            "closing_cents": balance,
            "offset_cents": offset,
            "instalments": instalments,
            "actual": bool(fact),
        })
        previous = today

    return rows


def summarise(rows: list[dict], interest_only_months: int = 0) -> dict:
    """Totals for a schedule from `amortise`, in cents. An empty schedule gives zeros."""
    return {
        "months": len(rows),
        "first_payment_cents": rows[0]["payment_cents"] if rows else 0,
        "required_payment_cents": rows[0]["required_cents"] if rows else 0,
        "payment_after_interest_only_cents": rows[interest_only_months]["payment_cents"] if 0 < interest_only_months < len(rows) else None,
        "highest_payment_cents": max((r["payment_cents"] for r in rows), default=0),
        "total_interest_cents": sum(r["interest_cents"] for r in rows),
        "total_paid_cents": sum(r["payment_cents"] for r in rows),
        "payments": sum(r["instalments"] for r in rows),
    }


def rate_including_fees(amount_cents: int, annual_rate: float, term_months: int, fees_cents: int) -> Optional[float]:
    """Nominal annual rate once upfront loan fees are spread over the full term (Excel RATE)."""
    if not amount_cents or not fees_cents:
        return annual_rate
    if fees_cents >= amount_cents:
        return None
    payment = monthly_payment(amount_cents, annual_rate, term_months)
    monthly = float(npf.rate(term_months, -payment, amount_cents - fees_cents, 0, guess=annual_rate / 12 or 0.001))
    return monthly * 12 if math.isfinite(monthly) else None
