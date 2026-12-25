# @featuretrace:property-analysis — check bank statement rows and project from the real balance
# Layer: domain
# Data flow: POST /api/property/reconcile -> reconcile(); analyse() -> known_months() -> amortise()
# Related: backend/app/calculations/loan.py, backend/app/routes/property.py, backend/tests/test_loan.py
"""The real loan. Interest, fees and redraws add to the balance; repayments and extras reduce it."""
from bisect import bisect_right
from datetime import date
from typing import Iterable, Mapping, Sequence

from app.calculations.loan import accrued_interest, june_before

ADDS = {"interest", "fee", "redraw", "dishonour"}  # a dishonour reverses a repayment
TOLERANCE_CENTS = 100
LATE_DAYS = 3  # a charge due on a weekend is listed up to this many days later


def _change(row: Mapping) -> int:
    if row["type"] == "rate_change":
        return 0
    return row["amount_cents"] if row["type"] in ADDS else -row["amount_cents"]


def _in_order(rows: Iterable[Mapping]) -> list[Mapping]:
    """By date. On one day interest comes first, because the bank charges it on the balance before that day."""
    return sorted(rows, key=lambda row: (row["date"], row["type"] != "interest"))


def _counts_from(row: Mapping, due: Sequence[date]) -> date:
    """The day a line counts from: interest and repayments listed just after a due date belong to it."""
    at = bisect_right(due, row["date"])
    late = at and row["type"] in ("interest", "repayment") and (row["date"] - due[at - 1]).days <= LATE_DAYS
    return due[at - 1] if late else row["date"]


def reconcile(opening_cents: int, opened: date, annual_rate: float, rows: Iterable[Mapping], due: Sequence[date] = ()) -> dict:
    """Running balance, and each interest charge against daily interest since the last one."""
    balance = opening_cents
    out = []
    for row in _in_order(rows):
        balance += _change(row)
        stated = row.get("balance_cents")
        out.append({
            **row, "running_cents": balance, "expected_cents": None, "difference_cents": None, "interest_differs": False,
            "balance_differs": stated is not None and stated != balance,
        })
        if stated is not None:
            balance = stated  # carry on from the bank's figure, so one gap is reported once
    # Interest builds up between the days that lines count from, which can differ from the order they are listed in.
    owed, rate, at, accrued, interest_paid = opening_cents, annual_rate, opened, 0.0, 0
    for row in sorted(out, key=lambda r: (_counts_from(r, due), r["type"] != "interest")):
        day = max(at, _counts_from(row, due))
        accrued += accrued_interest(owed, rate, at, day)
        at = day
        if row["type"] == "interest":
            row["expected_cents"] = round(accrued)
            row["difference_cents"] = row["amount_cents"] - row["expected_cents"]
            row["interest_differs"] = abs(row["difference_cents"]) > TOLERANCE_CENTS
            accrued = 0.0
            interest_paid += row["amount_cents"]
        elif row["type"] == "rate_change":
            rate = row["rate"]
        owed += _change(row) + (row["balance_cents"] - row["running_cents"] if row["balance_differs"] else 0)
    # Work out what each redraw should have cost, then see whether the bank's interest left it out.
    # Each kind of row is picked out once, and a redraw is dropped at its first charge that doesn't fit: a long statement stays quick.
    ignored, redrawn = [], {}
    for row in out:
        if row["type"] == "redraw":
            redrawn[row["date"]] = redrawn.get(row["date"], 0) + row["amount_cents"]
    interest = [r for r in out if r["type"] == "interest"]
    changes = [r for r in out if r["type"] == "rate_change"]
    for day, amount in sorted(redrawn.items()):
        last, fits = day, False
        for charge in interest:
            if charge["date"] <= day:
                continue
            until = max(last, _counts_from(charge, due))
            lost = accrued_interest(amount, _rate_on(annual_rate, changes, last), last, until)
            fits = charge["interest_differs"] and abs(charge["difference_cents"] + lost) <= TOLERANCE_CENTS
            if not fits:
                break
            last = until
        if fits:
            ignored.append(day)
    return {"rows": out, "balance_cents": balance, "principal_cents": opening_cents - balance, "interest_cents": interest_paid,
            "annual_rate": rate, "ignored_redraws": ignored}


def _rate_on(annual_rate: float, rows: list[dict], day: date) -> float:
    rates = [r["rate"] for r in rows if r["date"] <= day]
    return rates[-1] if rates else annual_rate


def known_months(opening_cents: int, opened: date, rows: Iterable[Mapping], due: Sequence[date], amount_cents: int) -> tuple[dict, list[dict]]:
    """Statement rows as months for amortise(), and lump sums for anything after the last whole month."""
    rows = sorted((r for r in rows if r["type"] != "rate_change"), key=lambda r: (_counts_from(r, due), r["type"] != "interest"))
    days = [_counts_from(r, due) for r in rows]
    done = bisect_right(due, opened)  # repayments already made when the statement opens
    last = max([opened, *days])
    balance, months, taken = opening_cents, {}, 0
    if done:
        # Lines for the last repayment can be listed after the opening day.
        taken = bisect_right(days, due[done - 1])
        balance += sum(_change(r) for r in rows[:taken])
        months[done] = {"closing_cents": balance}
    for month in range(done + 1, bisect_right(due, last) + 1):
        here = []
        while taken < len(rows) and days[taken] <= due[month - 1]:
            here.append(rows[taken])
            taken += 1

        def total(*kinds: str, among: list = here) -> int:
            return sum(r["amount_cents"] for r in among if r["type"] in kinds)

        balance += sum(_change(r) for r in here)
        months[month] = {
            "interest_cents": total("interest"), "payment_cents": total("repayment") - total("dishonour"),
            "closing_cents": max(0, balance), "instalments": sum(r["type"] == "repayment" for r in here),
            # A direct debit falls on the due day. Anything else that month is an extra, unless nothing was paid that day.
            "regular_cents": total("repayment", among=[r for r in here if _counts_from(r, due) == due[month - 1]]) or total("repayment"),
            "charged": [(r["date"], r["amount_cents"]) for r in here if r["type"] == "interest"],
            "by_june_cents": -sum(_change(r) for r in here if r["type"] != "interest" and _counts_from(r, due) <= june_before(due[month - 1])),
        }
    left = sum(_change(r) for r in rows[taken:])
    lumps = [{"date": last, "amount_cents": -left}] if left else []
    if not months and opening_cents != amount_cents:  # no repayment has fallen due yet
        lumps.append({"date": opened, "amount_cents": amount_cents - opening_cents})
    return months, lumps
