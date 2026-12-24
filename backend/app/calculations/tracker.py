# @featuretrace:property-analysis — check bank statement rows and project from the real balance
# Layer: domain
# Data flow: POST /api/property/reconcile -> reconcile(); analyse() -> known_months() -> amortise()
# Related: backend/app/calculations/loan.py, backend/app/routes/property.py, backend/tests/test_loan.py
"""The real loan. Interest, fees and redraws add to the balance; repayments and extras reduce it."""
from bisect import bisect_right
from datetime import date
from typing import Iterable, Mapping, Sequence

from app.calculations.loan import accrued_interest

ADDS = {"interest", "fee", "redraw", "dishonour"}  # a dishonour reverses a repayment
TOLERANCE_CENTS = 100


def _change(row: Mapping) -> int:
    if row["type"] == "rate_change":
        return 0
    return row["amount_cents"] if row["type"] in ADDS else -row["amount_cents"]


def _in_order(rows: Iterable[Mapping]) -> list[Mapping]:
    """By date. On one day interest comes first, because the bank charges it on the balance before that day."""
    return sorted(rows, key=lambda row: (row["date"], row["type"] != "interest"))


def reconcile(opening_cents: int, opened: date, annual_rate: float, rows: Iterable[Mapping]) -> dict:
    """Running balance, and each interest charge against daily interest since the last one."""
    balance, rate, at = opening_cents, annual_rate, opened
    accrued = interest_paid = 0
    out = []
    for row in _in_order(rows):
        accrued += accrued_interest(balance, rate, at, row["date"])
        at = row["date"]
        expected = difference = None
        if row["type"] == "interest":
            expected = round(accrued)
            difference = row["amount_cents"] - expected
            accrued = 0
            interest_paid += row["amount_cents"]
        elif row["type"] == "rate_change":
            rate = row["rate"]
        balance += _change(row)
        stated = row.get("balance_cents")
        out.append({
            **row, "running_cents": balance, "expected_cents": expected, "difference_cents": difference,
            "interest_differs": difference is not None and abs(difference) > TOLERANCE_CENTS,
            "balance_differs": stated is not None and stated != balance,
        })
        if stated is not None:
            balance = stated  # carry on from the bank's figure, so one gap is reported once
    # Work out what each redraw should have cost, then see whether the bank's interest left it out.
    ignored = []
    for day in sorted({r["date"] for r in out if r["type"] == "redraw"}):
        amount = sum(r["amount_cents"] for r in out if r["type"] == "redraw" and r["date"] == day)
        charges = [r for r in out if r["type"] == "interest" and r["date"] > day]
        last, matches = day, []
        for charge in charges:
            lost = accrued_interest(amount, _rate_on(annual_rate, out, last), last, charge["date"])
            matches.append(charge["interest_differs"] and abs(charge["difference_cents"] + lost) <= TOLERANCE_CENTS)
            last = charge["date"]
        if matches and all(matches):
            ignored.append(day)
    return {"rows": out, "balance_cents": balance, "principal_cents": opening_cents - balance, "interest_cents": interest_paid,
            "annual_rate": rate, "ignored_redraws": ignored}


def _rate_on(annual_rate: float, rows: list[dict], day: date) -> float:
    rates = [r["rate"] for r in rows if r["type"] == "rate_change" and r["date"] <= day]
    return rates[-1] if rates else annual_rate


def known_months(opening_cents: int, opened: date, rows: Iterable[Mapping], due: Sequence[date], amount_cents: int) -> tuple[dict, list[dict]]:
    """Statement rows as months for amortise(), and lump sums for anything after the last whole month."""
    rows = _in_order(r for r in rows if r["type"] != "rate_change")
    done = bisect_right(due, opened)  # repayments already made when the statement opens
    last = max([opened, *(r["date"] for r in rows)])
    balance, months, taken = opening_cents, {}, 0
    if done:
        months[done] = {"closing_cents": opening_cents}
    for month in range(done + 1, bisect_right(due, last) + 1):
        here = []
        while taken < len(rows) and rows[taken]["date"] <= due[month - 1]:
            here.append(rows[taken])
            taken += 1

        def total(*kinds: str, among: list = here) -> int:
            return sum(r["amount_cents"] for r in among if r["type"] in kinds)

        balance += sum(_change(r) for r in here)
        months[month] = {
            "interest_cents": total("interest"), "payment_cents": total("repayment") - total("dishonour"),
            "closing_cents": max(0, balance), "instalments": sum(r["type"] == "repayment" for r in here),
        }
    left = sum(_change(r) for r in rows[taken:])
    lumps = [{"date": last, "amount_cents": -left}] if left else []
    if not months and opening_cents != amount_cents:  # no repayment has fallen due yet
        lumps.append({"date": opened, "amount_cents": amount_cents - opening_cents})
    return months, lumps
