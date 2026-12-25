# @featuretrace:property-analysis — what the property is worth on any day
# Layer: domain
# Data flow: analyse(), after_tax() -> value_path() -> value on a day
# Related: backend/app/calculations/property.py, backend/app/calculations/returns.py, backend/tests/test_ledger.py
"""One value function for the yearly projection, the sale results and the 1 July 2027 split."""
import calendar
from itertools import pairwise
from datetime import date
from typing import Callable, Iterable, Mapping


def _months(start: date, end: date) -> float:
    """Months between two days. The same day of a later month, or that month's last day, is a whole number."""
    whole = (end.year - start.year) * 12 + end.month - start.month
    length = calendar.monthrange(end.year, end.month)[1]
    return whole + (min(end.day, length) - min(start.day, length)) / length


def value_path(
    price_cents: int, bought: date, valuations: Iterable[Mapping], growth_rate: float, growth_by_year: Mapping[int, float]
) -> Callable[[date], float]:
    """Return value(day). Between two known values it grows at the constant rate that joins them.

    After the last known value it uses `growth_by_year` (tax years), and `growth_rate` for any other year.
    """
    known = [(bought, float(price_cents)), *sorted((v["date"], float(v["value_cents"])) for v in valuations)]
    last_day, last_value = known[-1]

    def value(day: date) -> float:
        """Value in cents on one day."""
        for (from_day, from_value), (to_day, to_value) in pairwise(known):
            if day <= to_day:
                return from_value * (to_value / from_value) ** (_months(from_day, day) / _months(from_day, to_day))
        if not growth_by_year:
            return last_value * (1 + growth_rate) ** (_months(last_day, day) / 12)
        amount, at = last_value, last_day
        while at < day:
            year = at.year + (at.month >= 7)
            until = min(day, date(year, 7, 1))
            amount *= (1 + growth_by_year.get(year, growth_rate)) ** (_months(at, until) / 12)
            at = until
        return amount

    return value
