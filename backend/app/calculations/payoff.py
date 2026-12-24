# @featuretrace:property-analysis — what to pay to finish the loan in a chosen number of years
# Layer: service
# Data flow: loan parts -> finish_in() -> AnalysisResult.finish_in
# Related: backend/app/calculations/property.py, frontend/components/views/FinishIn.tsx
"""The level monthly payment that clears what is owed today by a chosen date."""
import math
from datetime import date
from typing import Iterable, Mapping, Optional, Sequence

from app.calculations.loan import INSTALMENTS, due_dates, monthly_payment

LONGEST = 1200  # months; a payment that takes longer than this never clears the loan


def _interest_left(balance: float, pay: float, months: Iterable[tuple[float, float, float]]) -> tuple[float, float]:
    """Pay the same each month. Returns the interest, and what is still owed after the last month (negative when overpaid)."""
    total = 0.0
    for rate, offset, lump in months:
        if balance > offset:
            interest = (balance - offset) * rate
            total += interest
            balance += interest
        balance -= pay + lump
    return total, balance


def _level_payment(balance: int, months: list[tuple[float, float, float]]) -> int:
    """The smallest whole-cent payment that leaves nothing owing after `months`."""
    # What is left falls in a straight line as the payment rises, unless the offset covers the loan before the end.
    nothing = _interest_left(balance, 0, months)[1]
    guess = math.ceil(nothing / (nothing - _interest_left(balance, 1, months)[1]))
    if guess > 0 and _interest_left(balance, guess, months)[1] <= 0 < _interest_left(balance, guess - 1, months)[1]:
        return guess
    low, high = 0, balance + round(balance * max(rate for rate, _, _ in months)) + 1
    while low < high:
        middle = (low + high) // 2
        if _interest_left(balance, middle, months)[1] <= 0:
            high = middle
        else:
            low = middle + 1
    return low


def finish_in(loans: Sequence[Mapping], parts: Sequence[Mapping], ends: Sequence[date], now: int, started: bool) -> list[dict]:
    """One row for each whole number of years that is sooner than the time left, counted from the next repayment.

    Uses the balance after the last repayment, the rate changes already entered, planned lump sums and the offset. The
    payment replaces the whole monthly repayment. Every part of a split loan is cleared by the same date.
    """
    first = now + 1 if started else 0
    live = []
    for loan, part in zip(loans, parts, strict=True):
        rows = part["rows"]
        if len(rows) <= first:
            continue
        months = []
        for k in range(first, len(rows)):
            row = rows[k]
            rate = row["annual_rate"] * (ends[k] - ends[k - 1]).days / 365 if loan["daily"] and k else row["annual_rate"] / 12
            months.append((rate, row["offset_cents"], row["lump_sum_cents"]))
        live.append((rows[first]["opening_cents"], months, sum(row["interest_cents"] for row in rows[first:]), rows[first]["paying_cents"]))
    if not live:
        return []
    planned = sum(interest for _, _, interest, _ in live)
    paying = sum(each for _, _, _, each in live)
    out = []
    for years in range(1, (max(len(months) for _, months, _, _ in live) - 1) // 12 + 1):
        pay = interest = 0
        for balance, months, unchanged, usual in live:
            if len(months) <= years * 12:  # this part is finished by then anyway
                pay, interest = pay + usual, interest + unchanged
                continue
            each = _level_payment(balance, months[:years * 12])
            pay, interest = pay + each, interest + round(_interest_left(balance, each, months[:years * 12])[0])
        out.append({
            "years": years, "date": ends[first + years * 12 - 1].isoformat(), "monthly_cents": pay,
            "extra_cents": pay - paying, "interest_cents": interest, "interest_saved_cents": planned - interest,
        })
    return out


def _run_down(balance: float, pay: float, rate: float, offset: float = 0) -> Optional[tuple[int, float]]:
    """Months until a level payment clears the balance and the interest on the way, or None if it never does."""
    if pay <= max(0, balance - offset) * rate / 12:
        return None
    months, total = 0, 0.0
    while balance > 0 and months < LONGEST:
        interest = max(0, balance - offset) * rate / 12
        total, balance, months = total + interest, balance + interest - pay, months + 1
    return (months, total) if balance <= 0 else None


def rate_today(loan: Mapping, row: Mapping, as_of: date) -> float:
    """The rate in force on a day. A change since the last repayment, `row`, isn't in that row yet."""
    dated = [*loan["rate_changes"], *(r for r in (loan["statement"] or {"rows": []})["rows"] if r["type"] == "rate_change")]
    since = [c for c in dated if c["date"] and date.fromisoformat(row["date"]) < c["date"] <= as_of]
    return max(since, key=lambda c: c["date"])["rate"] if since else row["annual_rate"]


def _pays(loan: Mapping, row: Mapping) -> int:
    """What the owner pays, averaged to a month: from the statement, from what they told us, or the projection."""
    statement = loan["statement"]
    if statement and not statement["rows"] and loan["repayment_mode"] == "hold" and loan["repayment_cents"]:
        pay = loan["repayment_cents"] + loan["extra_monthly_cents"]
    else:
        pay = (row["chosen_cents"] if row["actual"] else row["paying_cents"]) or row["paying_cents"]
    share, a_year = INSTALMENTS[loan["frequency"]]
    return round(pay * a_year / (12 * share)) if loan["accelerated"] else pay  # half a month each fortnight is 13 months' worth a year


def loans_today(loans: Sequence[Mapping], parts: Sequence[Mapping], now: int, started: bool, as_of: date) -> list[dict]:
    """Each part of the loan that is still owed: its balance, offset, rate and payment today, and the months it has left."""
    out = []
    for loan, part in zip(loans, parts, strict=True):
        rows, gone = part["rows"], now + 1 if started else 0
        if now >= len(rows) or gone >= loan["term_months"]:
            continue
        row = rows[now]
        balance = row["closing_cents"] if started else row["opening_cents"]
        if not balance:
            continue
        rate = rate_today(loan, row, as_of) if started else row["annual_rate"]
        offset = min(balance, row["offset_cents"] if started else loan["offset_cents"])
        interest_only = loan["interest_only_months"] > gone
        out.append({
            "balance_cents": balance, "offset_cents": offset, "annual_rate": rate, "interest_only": interest_only,
            "paying_cents": round((balance - offset) * rate / 12) + loan["extra_monthly_cents"] if interest_only else _pays(loan, row),
            "months_left": loan["term_months"] - gone, "months_to_repay": loan["term_months"] - max(gone, loan["interest_only_months"]),
        })
    return out


def standing(loans: Sequence[Mapping], parts: Sequence[Mapping], now: int, started: bool, as_of: date) -> Optional[dict]:
    """The facts today, with no guess about later rates: what today's payment does at today's rate, and what extras have done.

    An offset account counts at today's balance. The payment needed ignores it, as a lender's minimum does.
    None before the first repayment, for a split loan, and during an interest-only period.
    """
    if not started or len(loans) != 1 or len(parts[0]["rows"]) <= now + 1:
        return None
    loan, row = loans[0], parts[0]["rows"][now]
    left = loan["term_months"] - now - 1
    if loan["interest_only_months"] > now or left < 1:
        return None
    balance, rate = row["closing_cents"], rate_today(loan, row, as_of)
    pay, share = _pays(loan, row), INSTALMENTS[loan["frequency"]][0]
    early = pay * (1 - 1 / share) / 2  # what weekly and fortnightly payments take off the balance during a month, on average
    offset = row["offset_cents"] + early
    scheduled = parts[0]["scheduled"]
    planned = scheduled[now]["closing_cents"] if now < len(scheduled) else 0  # rounding clears a tiny loan early
    end = due_dates(loan["start_date"], LONGEST)
    lasts, before = _run_down(balance, pay, rate, offset), _run_down(planned, pay, rate, early)
    owed = float(balance)
    for _ in range(left):
        owed = max(0.0, owed + max(0.0, owed - offset) * rate / 12 - pay)
    ahead = max(0, planned - balance)
    return {
        "balance_cents": balance, "annual_rate": rate, "paying_cents": pay,
        "needed_cents": monthly_payment(balance, rate, left), "months_left": left, "term_ends": end[loan["term_months"] - 1].isoformat(),
        "months_at_this": lasts and lasts[0], "finishes": lasts and end[min(now + lasts[0], LONGEST - 1)].isoformat(),
        "owed_at_end_cents": round(owed),
        "ahead_cents": ahead, "needed_without_cents": monthly_payment(planned, rate, left),
        "months_sooner": before[0] - lasts[0] if ahead and before and lasts else None,
        "interest_saved_cents": round(before[1] - lasts[1]) if ahead and before and lasts else None,
    }
