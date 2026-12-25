# @featuretrace:property-analysis — one row a month, behind every report
# Layer: domain
# Data flow: analyse() -> Ledger -> total_by() -> years, tax_years, months
# Related: backend/app/calculations/property.py, backend/app/calculations/returns.py, backend/tests/test_ledger.py
"""The monthly ledger. Loan years, tax years and months are all sums of the same whole cents.

Month k of ownership ends at repayment k, and belongs to the tax year in which it starts.
"""
from bisect import bisect_right
from dataclasses import dataclass
from datetime import date, timedelta
from types import MappingProxyType
from typing import Mapping, Optional, Sequence

import numpy as np

from app.calculations.loan import accrued_interest, due_dates, june_before

SPREAD_EVENLY = (12, 26, 52)  # paid so often that the month a bill falls in doesn't matter


def tax_year(day: date) -> int:
    """The calendar year in which the day's tax year ends."""
    return day.year + (day.month >= 7)


def spread(total_cents: int, parts: int) -> np.ndarray:
    """Split whole cents over months so they add back exactly."""
    return np.diff(np.array([round(total_cents * k / parts) for k in range(parts + 1)], dtype=np.int64))


def spread_by(total_cents: int, weights: np.ndarray) -> np.ndarray:
    """Split whole cents in proportion to the weights, or evenly when they are all zero. Adds back exactly."""
    whole = float(weights.sum())
    if not whole:
        return spread(total_cents, len(weights))
    running = np.rint(total_cents * np.append(0.0, np.cumsum(weights)) / whole).astype(np.int64)
    running[-1] = total_cents
    return np.diff(running)


def total_by(keys: np.ndarray, values: np.ndarray) -> dict[int, int]:
    """Sum monthly cents by tax year or loan year."""
    names, at = np.unique(keys, return_inverse=True)
    out = np.zeros(len(names), dtype=np.int64)
    np.add.at(out, at, values)
    return dict(zip(names.tolist(), out.tolist(), strict=True))


@dataclass(frozen=True)
class Ledger:
    """One entry a month in every array. Money is int64 cents and closing figures are at the month's end."""

    starts: Sequence[date]
    ends: Sequence[date]  # the repayment dates
    tax_years: np.ndarray
    loan_years: np.ndarray
    rent: np.ndarray
    costs: dict[str, np.ndarray]
    interest: np.ndarray
    deductible: np.ndarray  # the share of each month's costs that can be deducted, 0 to 1
    tax_interest: np.ndarray  # the interest that can be deducted, in the tax year it counts in
    principal: np.ndarray
    lump_sum: np.ndarray
    required: np.ndarray
    closing: np.ndarray
    by_june: np.ndarray  # paid between the last repayment before 30 June and that day
    scheduled: np.ndarray
    offset: np.ndarray
    value: np.ndarray
    annual_rate: np.ndarray
    actual: np.ndarray

    @property
    def total_costs(self) -> np.ndarray:
        """Every cost line added up, for each month."""
        return np.sum(list(self.costs.values()), axis=0, dtype=np.int64)

    def owed_on(self, day: date) -> tuple[int, float, int]:
        """The loan on a 30 June or the last day: its balance, interest since the last repayment, and that repayment's month (-1 for none)."""
        last = int(np.searchsorted(self.ends, day, side="right")) - 1
        balance = int(self.closing[last]) if last >= 0 else int(self.closing[0] + self.principal[0] + self.lump_sum[0])
        if last + 1 >= len(self.ends):
            return balance, 0.0, last
        since = self.ends[last] if last >= 0 else self.starts[0]
        balance -= int(self.by_june[last + 1])
        kept = int(self.offset[last]) if last >= 0 else 0
        return balance, accrued_interest(balance - kept, float(self.annual_rate[last + 1]), since, max(since, day)), last

    @property
    def cash_flow(self) -> np.ndarray:
        """Money in less money out for each month, before tax."""
        return self.rent - self.total_costs - self.interest - self.principal - self.lump_sum

    def as_arrays(self) -> dict:
        """The months for the API: arrays, because one object a month is several times the size."""
        return {
            "start": [day.isoformat() for day in self.starts],
            "date": [day.isoformat() for day in self.ends],
            "tax_year": self.tax_years.tolist(),
            "rent_cents": self.rent.tolist(),
            "costs": {name: values.tolist() for name, values in self.costs.items() if values.any()},
            "annual_rate": [round(rate, 6) for rate in self.annual_rate.tolist()],
            "interest_cents": self.interest.tolist(),
            "principal_cents": self.principal.tolist(),
            "lump_sum_cents": self.lump_sum.tolist(),
            "required_cents": self.required.tolist(),
            "closing_cents": self.closing.tolist(),
            "scheduled_balance_cents": self.scheduled.tolist(),
            "value_cents": self.value.tolist(),
            "actual_months": int(self.actual.sum()),
        }


def month_for(day: date, near: int, tax_years: np.ndarray) -> int:
    """The month that something dated `day` is reported in: `near`, or the first one of its tax year when that differs."""
    if tax_years[near] == tax_year(day):
        return near
    return min(int(np.searchsorted(tax_years, tax_year(day))), len(tax_years) - 1)


def month_on(day: date, starts: Sequence[date], tax_years: np.ndarray) -> int:
    """The month of ownership a day is reported in. Early July is never put in the tax year that has just ended."""
    return month_for(day, max(0, bisect_right(starts, day) - 1), tax_years)


def with_actuals(
    planned: np.ndarray, actuals: Mapping[int, int], tax_years: np.ndarray, *, forecast: str = "actual", now: int,
    bills: Mapping[int, Mapping[int, int]] = MappingProxyType({}), today: int = 0, resets: Sequence[int] = (),
) -> np.ndarray:
    """Replace a tax year's planned total with the real one, and carry the difference on to later years.

    A year carries on only when it says something about the next one: twelve months owned, over by the tax year `now`,
    and not $0. "actual_unfinished" also uses a year that hasn't ended, and "planned" never carries on. `bills` holds
    a year's bills by month instead of its total; a year that isn't over keeps its plan after the month `today`, less the
    instalment due the month after the last bill, which that bill has already paid. A
    month in `resets` has a new planned amount, so nothing carries on past it.
    """
    out = planned.copy()
    months = np.arange(len(out))
    for year in sorted({*actuals, *bills}):
        here = tax_years == year
        if not here.any():
            continue
        before = int(out[here].sum())
        if year in bills:
            last = max(bills[year])
            reach = max(today, last)
            if reach == last and last + 1 < len(out) and not planned[last] and planned[last + 1] and here[last + 1]:
                reach = max(reach, last + 1)  # the plan's bill for next month is this one, due a few days early
            covered = here if year < now else here & (months <= reach)
            out[covered] = 0
            for month, cents in bills[year].items():
                out[month] = cents
        else:
            out[here] = spread_by(actuals[year], out[here])
        amount = int(out[here].sum())
        over = year < now or forecast == "actual_unfinished"
        if before and amount and forecast != "planned" and over and int(here.sum()) == 12:
            last = int(months[here][-1])
            later = (months > last) & (months < min((k for k in resets if k > last), default=len(out)))
            out[later] = np.rint(out[later] * (amount / before)).astype(np.int64)
    return out


def _yearly_months(amount_cents: int, times: int, due_month: int, growth: float, grows_from: int, starts: Sequence[date]) -> np.ndarray:
    """A yearly amount by month, paid `times` a year from `due_month`, growing each twelve months."""
    due = {(due_month - 1 + k * 12 // times) % 12 + 1 for k in range(times)}
    out = np.zeros(len(starts), dtype=np.int64)
    for first in range(0, len(starts), 12):
        count = min(12, len(starts) - first)
        yearly = amount_cents * (1 + growth) ** max(0, first // 12 + 2 - grows_from)
        if times in SPREAD_EVENLY:
            out[first:first + count] = spread(round(yearly * count / 12), count)
        else:
            hits = [first + k for k in range(count) if starts[first + k].month in due]
            out[hits] = spread(round(yearly), times)[:len(hits)]
    return out


def cost_months(line: Mapping, starts: Sequence[date], tax_years: np.ndarray, default_growth: float, as_of: date) -> np.ndarray:
    """One cost line by month: the plan, with its changes and end date, then real bills or yearly totals.

    `amount_cents` is a whole year's cost, paid `times_a_year` from `due_month`. A one-off bill comes on top and never
    changes the forecast.
    """
    growth = default_growth if line.get("growth_rate") is None else line["growth_rate"]
    out = _yearly_months(line["amount_cents"], line.get("times_a_year", 12), line.get("due_month", 7), growth, line.get("grows_from_year", 2), starts)
    resets = []
    for change in sorted(line.get("changes") or [], key=lambda c: c["date"]):
        at = month_on(change["date"], starts, tax_years)
        out[at:] = _yearly_months(change["amount_cents"], change["times_a_year"], change["date"].month, growth, 2, starts[at:])
        resets.append(at)
    if line.get("end_date"):
        out[bisect_right(starts, line["end_date"]):] = 0
    last_day = due_dates(starts[0], len(starts) + 1)[-1]
    regular: dict[int, dict[int, int]] = {}
    one_off = np.zeros(len(starts), dtype=np.int64)
    for bill in line.get("bills") or []:
        if bill["date"] >= last_day:
            continue
        at = month_on(bill["date"], starts, tax_years)
        if bill["one_off"]:
            one_off[at] += bill["amount_cents"]
        else:
            year = regular.setdefault(tax_year(bill["date"]), {})
            year[at] = year.get(at, 0) + bill["amount_cents"]
    return one_off + with_actuals(
        out, line.get("actuals") or {}, tax_years, forecast=line.get("forecast", "actual"), now=tax_year(as_of),
        bills=regular, today=month_on(as_of, starts, tax_years), resets=resets)


def rented_share(starts: Sequence[date], ends: Sequence[date], rented_from: date) -> np.ndarray:
    """The part of each month from the day the property was first available to rent."""
    return np.array([
        min(1.0, max(0.0, (end - max(start, rented_from)).days / max(1, (end - start).days)))
        for start, end in zip(starts, ends, strict=True)
    ])


def weekly_rent(rent: Mapping, day: date, years_owned: int, growth_rate: float) -> float:
    """The weekly rent in force on a day. Once a change is dated, growth waits for the anniversary of the last one."""
    changes = sorted(rent.get("changes") or [], key=lambda c: c["date"])
    if not changes:
        return rent["weekly_cents"] * (1 + growth_rate) ** years_owned
    last = changes[-1]
    if day >= last["date"]:
        since = day.year - last["date"].year - ((day.month, day.day) < (last["date"].month, last["date"].day))
        return last["weekly_cents"] * (1 + growth_rate) ** since
    return next((c["weekly_cents"] for c in reversed(changes) if c["date"] <= day), rent["weekly_cents"])


def _rent_by_date(
    rent: Mapping, starts: Sequence[date], final: date, tax_years: np.ndarray, first: date, *, vacancy_weeks: float, growth_rate: float, paid: str,
) -> np.ndarray:
    """Rent on each payment date, at the rate in force that day. Empty weeks are for the years after the last dated change."""
    out = np.zeros(len(starts))
    dated = max((tax_year(c["date"]) for c in rent.get("changes") or []), default=0)
    if paid == "monthly":
        days = [day for day in due_dates(first, len(starts) + 1) if day < final]
    else:
        days = [first + timedelta(days=k) for k in range(0, (final - first).days, 7 if paid == "weekly" else 14)]
    weeks = {"weekly": 1, "fortnightly": 2, "monthly": 52 / 12}[paid]
    for day in days:
        month = month_on(day, starts, tax_years)
        let = 1 if tax_year(day) <= dated else (52 - vacancy_weeks) / 52
        out[month] += round(weekly_rent(rent, day, month // 12, growth_rate) * weeks * let)
    return out.astype(np.int64)


def rent_months(
    rent: Mapping, starts: Sequence[date], ends: Sequence[date], tax_years: np.ndarray, *,
    vacancy_weeks: float, growth_rate: float, paid: str, rented_from: date, now: int,
) -> np.ndarray:
    """One rent by month, after vacancies. Weekly and fortnightly rent lands on its payment dates."""
    first_payment: Optional[date] = rent.get("first_payment")
    if first_payment or rent.get("changes"):
        out = _rent_by_date(rent, starts, ends[-1], tax_years, first_payment or rented_from, vacancy_weeks=vacancy_weeks, growth_rate=growth_rate, paid=paid)
        return with_actuals(out, rent.get("actuals") or {}, tax_years, forecast=rent.get("forecast", "actual"), now=now)
    count = len(starts)
    yearly = np.array([rent["weekly_cents"] * (52 - vacancy_weeks) * (1 + growth_rate) ** (k // 12) for k in range(count)])
    if paid == "monthly":
        out = np.zeros(count, dtype=np.int64)
        for first in range(0, count, 12):
            size = min(12, count - first)
            out[first:first + size] = spread(round(yearly[first] * size / 12), size)
        out = np.rint(out * rented_share(starts, ends, rented_from)).astype(np.int64)
    else:
        step = 7 if paid == "weekly" else 14
        edges = np.array([(day - starts[0]).days for day in [*starts, ends[-1]]])
        offset = max(0, (rented_from - starts[0]).days)
        # Payments before each edge; the difference is how many land in the month.
        so_far = np.maximum(0, -(-(edges - offset) // step))
        out = np.rint(np.diff(so_far) * yearly / 52 * (step // 7)).astype(np.int64)
    return with_actuals(out, rent.get("actuals") or {}, tax_years, forecast=rent.get("forecast", "actual"), now=now)


def interest_by_accrual(interest: np.ndarray, starts: Sequence[date], ends: Sequence[date], tax_years: np.ndarray) -> np.ndarray:
    """Interest moved to the tax year it built up in, when a month crosses 30 June."""
    out = interest.astype(np.int64)
    for k, end in enumerate(ends):
        start = ends[k - 1] if k else starts[0]
        july = june_before(end) + timedelta(days=1)
        if start < july < end:
            moved = round(int(interest[k]) * (end - july).days / (end - start).days)  # days, as a timedelta overflows on a large loan
            out[k] -= moved
            out[month_for(july, k, tax_years)] += moved
    return out


def interest_by_charge(interest: np.ndarray, ends: Sequence[date], tax_years: np.ndarray, listed: Mapping[int, Sequence[tuple[date, int]]]) -> np.ndarray:
    """Interest moved to the tax year it was charged in. `listed` has the bank's own dates, by loan month from 1."""
    out = np.zeros(len(interest), dtype=np.int64)
    for k, cents in enumerate(interest.tolist()):
        charges = listed.get(k + 1) or [(ends[k], cents)]
        whole = sum(each for _, each in charges)
        for day, each in charges:  # `interest` is less than was charged while the property can't be rented
            out[month_for(day, k, tax_years)] += round(each * cents / whole) if whole else 0
    return out
