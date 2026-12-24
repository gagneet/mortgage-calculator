# @featuretrace:property-analysis — one ordinary year at today's figures and rules, with nothing growing
# Layer: domain
# Data flow: AnalysisRequest, analysis -> reality() -> POST /api/property/analyse
# Related: backend/app/data/rules.json, backend/app/calculations/reference.py, frontend/components/views/RealityView.tsx
"""The reality check. Rent, rates and costs stay where they are today. The law shows as a limit, never as income."""
from datetime import date, timedelta
from typing import Any, Mapping, Optional

from app.calculations.ledger import tax_year
from app.calculations.loan import due_dates, monthly_payment
from app.calculations.property import WEEKS_PER_YEAR, land_tax_cents
from app.calculations.reference import rules
from app.calculations.tax import losses_are_quarantined, total_tax

RATE_STEP = 0.0025  # the Reserve Bank's usual move


def _rent_now(income: Any, today: date) -> tuple[int, Optional[date]]:
    """This week's rent, and the day it last changed."""
    past = sorted((c for c in income.rent_changes if c.date <= today), key=lambda c: c.date)
    weekly = past[-1].weekly_cents if past else income.weekly_rent_cents
    return weekly + sum(each.weekly_cents for each in income.other_rents), past[-1].date if past else None


def _cost_now(line: Any, today: date) -> int:
    """A year of one cost at its latest known amount: a new amount, a real year, a year of bills, or what was entered."""
    if line.end_date and line.end_date < today:
        return 0
    changes = [c for c in line.changes if c.date <= today]
    if changes:
        return max(changes, key=lambda c: c.date).amount_cents
    real = [year for year, cents in line.actuals.items() if cents and year <= tax_year(today)]
    if real:
        return line.actuals[max(real)]
    year_ago = today - timedelta(days=365)
    bills = [b for b in line.bills if not b.one_off and b.date <= today]
    if bills and min(b.date for b in bills) <= year_ago:
        return sum(b.amount_cents for b in bills if b.date > year_ago)
    return line.amount_cents


def _tax_back(owners: list, taxable: float, year: int) -> float:
    """Tax on an ordinary year, negative when it comes back."""
    out = 0.0
    for owner in owners:
        part = taxable * owner.share
        if owner.tax_rate is not None:
            out += part * owner.tax_rate
        else:
            out += total_tax(owner.other_income_cents + part, year) - total_tax(owner.other_income_cents, year)
    return out


def _add_months(day: date, months: int) -> date:
    return due_dates(day, months + 1)[-1]


def reality(request: Any, result: Mapping, lines: list, land_value_cents: int, today: date) -> dict:
    """One year from today with today's rent, rate, costs and rules.

    The rent counts all 52 weeks, and one empty week is given beside it. A cost is the latest real amount, or what was
    entered. The tax is for an ordinary year, so stamp duty and other once-only claims are left out.
    """
    state, law = request.property.state, rules()
    now, months = result["as_of"], result["months"]
    started = now["started"]
    year = tax_year(today)
    weekly, last_rise = _rent_now(request.income, today)
    rent = weekly * WEEKS_PER_YEAR

    fees = sorted((c for c in request.income.management_changes if c.date <= today), key=lambda c: c.date)
    management = round(rent * (fees[-1].rate if fees else request.income.management_rate))
    letting = round(weekly * request.income.letting_fee_weeks / request.income.new_tenant_every_years)
    tax_input = request.land_tax
    if not tax_input.applies:
        land_tax = 0
    elif year in tax_input.actuals:
        land_tax = tax_input.actuals[year]
    elif tax_input.annual_cents is not None:
        land_tax = tax_input.annual_cents
    else:
        land_tax = land_tax_cents(state, land_value_cents, request.property.unit_entitlement or 1.0, year)
    costs = [{"id": line.id, "label": line.label, "cents": _cost_now(line, today)} for line in lines]
    costs += [{"id": "management", "label": "Property manager", "cents": management}, {"id": "letting", "label": "Finding tenants", "cents": letting},
              {"id": "land_tax", "label": "Land tax", "cents": land_tax},
              {"id": "bank_fees", "label": "Bank fees", "cents": sum(part.bank_fee_monthly_cents for part in request.parts) * 12}]
    costs = [each for each in costs if each["cents"]]
    spent = sum(each["cents"] for each in costs)

    # The loan at today's balance and rate. `next_one` is the next repayment's place in the ledger.
    owed, rate = now["balance_cents"], now["annual_rate"]
    next_one = now["month"] if started else 0
    left = max(0, max(part.term_months for part in request.parts) - next_one)
    if not owed or not left or next_one >= len(months["interest_cents"]):
        owed = left = 0
    standing = result["standing"]
    offset = min(owed, sum(part.offset_cents + part.offset_monthly_cents * next_one for part in request.parts))
    interest = round((owed - offset) * rate)
    usual = months["interest_cents"][next_one] + months["principal_cents"][next_one] if owed else 0
    paying = standing["paying_cents"] if standing else usual
    needed = monthly_payment(owed, rate, left) if owed else 0
    repaid = paying * 12
    buffer = law["lender_test"]["buffer"]

    cash = rent - spent - repaid
    current = next((y for y in result["tax_years"] if y["tax_year"] == year + (0 if started else 1)), result["tax_years"][-1])
    depreciation = current["deductions"]["building_cents"] + current["deductions"]["fixtures_cents"]
    taxable = rent - spent - interest - depreciation
    bought = request.purchase
    trapped = taxable < 0 and losses_are_quarantined(max(year, 2028), bought.contract_date or request.settled, bought.new_build)
    owners = request.tax.owners or [_Alone(request.tax)]
    tax = 0.0 if trapped else _tax_back(owners, taxable, year)

    rule = law["rent_rises"][state]
    since = last_rise or (request.purchase.first_rented_date or request.settled if started else None)
    allowed = _add_months(since, rule["every_months"]) if since else None
    if allowed and allowed < today + timedelta(days=rule["notice_days"]):
        allowed = today + timedelta(days=rule["notice_days"])
    cap = round(1.1 * law["canberra_rents"]["yearly_change"], 5) if rule["capped"] else None
    return {
        "weekly_rent_cents": weekly, "rent_cents": rent, "costs": costs, "total_costs_cents": spent,
        "balance_cents": owed, "annual_rate": rate, "interest_cents": interest, "principal_cents": repaid - interest, "repayment_cents": paying,
        "needed_cents": needed, "months_left": left,
        "cash_cents": cash, "depreciation_cents": depreciation, "taxable_cents": taxable, "tax_cents": round(tax), "losses_wait": trapped,
        "after_tax_cents": cash - round(tax),
        # What the rent would have to be, with the manager's share of it, for nothing to come out of your pocket.
        "rent_to_break_even_cents": round((spent - management + repaid) / WEEKS_PER_YEAR / (1 - min(0.9, management / rent))) if rent else None,
        "rate_step": RATE_STEP, "step_cents": monthly_payment(owed, rate + RATE_STEP, left) - needed if owed else 0,
        "tested_rate": rate + buffer, "tested_cents": monthly_payment(owed, rate + buffer, left) if owed else 0,
        "rent_rise": {
            "since": since and since.isoformat(), "allowed_from": allowed and allowed.isoformat(),
            "notice_by": allowed and (allowed - timedelta(days=rule["notice_days"])).isoformat(),
            "cap_rate": cap, "most_cents": None if cap is None else round(weekly * cap),
        },
    }


class _Alone:
    """The single owner, when no owners are listed."""

    def __init__(self, tax: Any) -> None:
        self.share, self.tax_rate, self.other_income_cents = 1.0, tax.tax_rate, tax.other_income_cents
