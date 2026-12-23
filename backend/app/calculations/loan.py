# @featuretrace:property-analysis — loan repayments, interest and payoff date
# Layer: domain
# Data flow: analyse() -> amortise() -> summarise()
# Related: backend/app/calculations/property.py, backend/tests/test_engine.py
"""Loan amortisation. All money is integer cents; rates are decimals (0.065 = 6.5%)."""
import math
from datetime import date
from typing import Iterable, Mapping, Optional

import numpy_financial as npf
from dateutil.relativedelta import relativedelta


def monthly_payment(balance_cents: int, annual_rate: float, months: int) -> int:
    """Excel PMT, rounded up so the loan is never left with a balloon at the end."""
    if balance_cents <= 0:
        return 0
    return math.ceil(round(-float(npf.pmt(annual_rate / 12, months, balance_cents)), 6))


def amortise(
    amount_cents: int,
    annual_rate: float,
    term_months: int,
    start: date,
    rate_changes: Iterable[Mapping] = (),
    extra_monthly_cents: int = 0,
) -> list[dict]:
    """Month-by-month schedule.

    The required repayment is set at the start and again at each rate change, as if no extras
    had been paid. Extras come on top, so they shorten the loan instead of shrinking the repayment.
    """
    rates = {c["month"]: c["rate"] for c in rate_changes}
    rate = annual_rate
    balance = scheduled = amount_cents  # `scheduled` is the balance if no extras were ever paid
    payment = monthly_payment(amount_cents, rate, term_months)
    rows: list[dict] = []

    for month in range(1, term_months + 1):
        if balance <= 0:
            break
        if month in rates:
            rate = rates[month]
            payment = monthly_payment(scheduled, rate, term_months - month + 1)

        interest = round(balance * rate / 12)
        paid = min(payment + extra_monthly_cents, balance + interest)
        principal = paid - interest
        rows.append({
            "month": month,
            "date": (start + relativedelta(months=month - 1)).isoformat(),
            "annual_rate": rate,
            "opening_cents": balance,
            "interest_cents": interest,
            "principal_cents": principal,
            "payment_cents": paid,
            "closing_cents": balance - principal,
        })
        balance -= principal
        scheduled = max(0, scheduled + round(scheduled * rate / 12) - payment)

    return rows


def summarise(rows: list[dict]) -> dict:
    """Totals for a schedule from `amortise`, in cents. An empty schedule gives zeros."""
    return {
        "months": len(rows),
        "first_payment_cents": rows[0]["payment_cents"] if rows else 0,
        "highest_payment_cents": max((r["payment_cents"] for r in rows), default=0),
        "total_interest_cents": sum(r["interest_cents"] for r in rows),
        "total_paid_cents": sum(r["payment_cents"] for r in rows),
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
