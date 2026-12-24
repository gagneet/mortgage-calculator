# @featuretrace:property-analysis — compare the current loan with other offers
# Layer: domain
# Data flow: POST /api/property/compare-loans -> compare() -> amortise()
# Related: backend/app/calculations/loan.py, backend/app/routes/property.py, backend/tests/test_reports.py
"""Refinancing. The cost of a loan is its interest and fees, never its repayments, so a longer term isn't a saving."""
from datetime import date
from typing import Mapping, Optional

import numpy as np

from app.calculations.loan import amortise


def _costs(balance_cents: int, months_left: int, offer: Mapping, start: date) -> tuple[list[dict], np.ndarray]:
    """The schedule, and total interest and yearly fees by the end of each month."""
    term = offer.get("term_months") or months_left
    fixed = offer.get("fixed_months", 0)
    changes = [{"month": fixed + 1, "rate": offer["revert_rate"]}] if 0 < fixed < term and offer.get("revert_rate") is not None else []
    rows = amortise(balance_cents, offer["annual_rate"], term, start, changes)
    interest = np.cumsum([r["interest_cents"] for r in rows])
    fees = offer.get("yearly_cents", 0) * np.arange(1, len(rows) + 1) / 12
    return rows, interest + fees


def _at(total: np.ndarray, months: int) -> float:
    return float(total[min(months, len(total)) - 1])


def compare(balance_cents: int, months_left: int, current: Mapping, offers: list[Mapping], switching_cents: int, start: date) -> list[dict]:
    """The current loan first, then each offer with its costs and the month the switch pays for itself."""
    _, staying = _costs(balance_cents, months_left, current, start)
    out = []
    for index, offer in enumerate([current, *offers]):
        rows, total = _costs(balance_cents, months_left, offer, start)
        once = switching_cents + offer.get("upfront_cents", 0) - offer.get("cashback_cents", 0) if index else 0
        length = max(len(staying), len(total))
        ahead = [_at(staying, month) - _at(total, month) - once for month in range(1, length + 1)]
        pays: Optional[int] = next((month for month, saved in enumerate(ahead, 1) if saved > 0), None) if index else None
        monthly = rows[0]["payment_cents"]
        out.append({
            "name": offer["name"], "months": len(rows), "monthly_cents": monthly, "weekly_cents": round(monthly * 12 / 52),
            "fortnightly_cents": round(monthly * 12 / 26), "yearly_cents": monthly * 12,
            "highest_payment_cents": max(r["payment_cents"] for r in rows), "once_cents": once,
            "cost_2_years_cents": round(_at(total, 24) + once), "cost_5_years_cents": round(_at(total, 60) + once),
            "cost_full_cents": round(float(total[-1]) + once), "saved_full_cents": round(ahead[-1]), "pays_for_itself_month": pays,
            "longer_term": len(rows) > len(staying),
        })
    return out
