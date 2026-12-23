# @featuretrace:property-analysis — cash to buy, tax each year, and the result of selling in any year
# Layer: domain
# Data flow: analyse_property() -> after_tax() -> total_tax(), gain_tax()
# Related: backend/app/calculations/tax.py, backend/app/calculations/property.py, backend/tests/test_tax.py
"""After-tax cash flow and the real return on the cash put in, by tax year (1 July to 30 June).

Inputs and results are cents. Working figures are floats and are rounded once, on the way out.
"""
from datetime import date
from functools import partial
from itertools import groupby
from typing import Optional

import numpy as np
from dateutil.relativedelta import relativedelta

from app.calculations.tax import REFORM_YEAR, gain_tax, losses_are_quarantined, real_gain, total_tax

BUILDING_LIFE_YEARS = 40  # capital works are claimed at 2.5% a year
BORROWING_MONTHS = 60


def tax_year(day: date) -> int:
    """The calendar year in which the day's tax year ends."""
    return day.year + (day.month >= 7)


def internal_rate(flows: np.ndarray, years: np.ndarray) -> Optional[float]:
    """Annual rate at which the dated flows are worth nothing today (Excel XIRR), or None if there isn't one.

    Bisection, because numpy-financial's irr finds every root of a 360-degree polynomial.
    """
    def value(rate: float) -> float:
        return float(np.sum(flows * (1 + rate) ** -years))

    low, high = -0.95, 1.0
    if not value(low) > 0 > value(high):
        return None
    for _ in range(50):
        middle = (low + high) / 2
        low, high = (middle, high) if value(middle) > 0 else (low, middle)
    return low


def _depreciate(cost: float, life_years: float, diminishing: bool, months: list[int]) -> list[float]:
    """Decline in value for each tax year, given the months owned in each."""
    left, claims = float(cost), []
    for count in months:
        yearly = left * 2 / life_years if diminishing else cost / life_years
        claims.append(min(left, yearly * count / 12))
        left -= claims[-1]
    return claims


def after_tax(
    *,
    years: list[dict],
    schedule: list[dict],
    start: date,
    term_months: int,
    price_cents: int,
    growth_rate: float,
    loan_cents: int,
    loan_fees_cents: int,
    lmi_cents: int,
    duty_cents: int,
    duty_is_deductible: bool,
    legal_cents: int,
    inspection_cents: int,
    registration_cents: int,
    furnishings_cents: int,
    rebate_cents: int,
    contract_date: date,
    new_build: bool,
    other_income_cents: int,
    construction_cost_cents: int,
    building_age_years: int,
    fixtures_cents: int,
    asset_life_years: float,
    diminishing: bool,
    selling_rate: float,
    selling_fixed_cents: int,
    inflation_rate: float,
    savings_rate: float,
) -> dict:
    """Tax each year and the result of selling at the end of each tax year.

    `years` and `schedule` come from analyse(). Tax is counted in the year it relates to, and other income
    stays level. Fixtures already in an established home can't be claimed (bought after 9 May 2017).
    """
    borrowing = loan_fees_cents + lmi_cents
    upfront = {
        "deposit_cents": price_cents - loan_cents, "stamp_duty_cents": duty_cents, "legal_cents": legal_cents,
        "inspection_cents": inspection_cents, "registration_cents": registration_cents,
        "loan_fees_cents": loan_fees_cents, "lmi_cents": lmi_cents, "furnishings_cents": furnishings_cents,
        "rebate_cents": -rebate_cents,
    }
    cash_needed = sum(upfront.values())

    # Spread each loan year evenly over its months, then regroup the months by tax year.
    length = [min(12, term_months - index * 12) for index in range(len(years))]
    rent = np.concatenate([np.full(n, y["rent_cents"] / n) for y, n in zip(years, length, strict=True)])
    costs = np.concatenate([np.full(n, y["total_costs_cents"] / n) for y, n in zip(years, length, strict=True)])
    interest, principal = np.zeros(term_months), np.zeros(term_months)
    interest[:len(schedule)] = [row["interest_cents"] for row in schedule]
    principal[:len(schedule)] = [row["principal_cents"] for row in schedule]
    flows = rent - costs - interest - principal
    times = np.arange(1, term_months + 1) / 12

    names = [tax_year(start + relativedelta(months=month)) for month in range(term_months)]
    spans = [(name, len(list(group))) for name, group in groupby(names)]
    months = [count for _, count in spans]
    before_reform = sum(count for name, count in spans if name < REFORM_YEAR)

    building_months = max(0, BUILDING_LIFE_YEARS - building_age_years) * 12
    claimable_fixtures = fixtures_cents if new_build else 0
    fixtures = _depreciate(claimable_fixtures, asset_life_years, diminishing, months)
    furniture = _depreciate(furnishings_cents, asset_life_years, diminishing, months)
    borrowing_months = min(BORROWING_MONTHS, term_months)

    cost_base = price_cents - rebate_cents + legal_cents + inspection_cents + registration_cents
    if not duty_is_deductible:
        cost_base += duty_cents

    marginal = (total_tax(other_income_cents + 10_000, REFORM_YEAR) - total_tax(other_income_cents, REFORM_YEAR)) / 10_000
    savings = savings_rate * (1 - marginal)

    def value_after(month: int) -> float:
        return price_cents * (1 + growth_rate) ** (month / 12)

    def rental_tax(name: int, net: float, waiting: float) -> tuple[float, float, float]:
        """Income added by the property, the tax on it (negative is a saving), and losses still waiting."""
        if net > 0:
            used = min(net, waiting)
            net, waiting = net - used, waiting - used
        elif losses_are_quarantined(name, contract_date, new_build):
            net, waiting = 0.0, waiting - net
        return net, total_tax(other_income_cents + net, name) - total_tax(other_income_cents, name), waiting

    rows, first, waiting, cumulative = [], 0, 0.0, 0.0
    claimed_old = claimed_new = 0.0  # building and fixture claims, which come off the cost base
    for index, (name, count) in enumerate(spans):
        end = first + count
        part = slice(first, end)
        building = construction_cost_cents / (BUILDING_LIFE_YEARS * 12) * max(0, min(end, building_months) - first)
        loan_costs = borrowing / borrowing_months * max(0, min(end, borrowing_months) - first)
        deductions = {
            "running_costs_cents": float(costs[part].sum()),
            "interest_cents": float(interest[part].sum()),
            "loan_costs_cents": loan_costs,
            "building_cents": building,
            "fixtures_cents": fixtures[index] + furniture[index],
            "stamp_duty_cents": duty_cents if duty_is_deductible and index == 0 else 0,
        }
        income = float(rent[part].sum())
        net = income - sum(deductions.values())
        waiting_before = waiting
        _, tax, waiting = rental_tax(name, net, waiting_before)
        before_tax = float(flows[part].sum())
        flows[end - 1] -= tax
        cumulative += before_tax - tax
        if name < REFORM_YEAR:
            claimed_old += building + fixtures[index]
        else:
            claimed_new += building + fixtures[index]

        # Sell on the last day of this tax year. Loan costs not yet claimed are deducted now.
        price = value_after(end)
        selling = price * selling_rate + selling_fixed_cents * (1 + inflation_rate) ** (end / 12)
        received = price - selling
        unclaimed = borrowing - borrowing / borrowing_months * min(end, borrowing_months)
        added, sale_year_tax, losses = rental_tax(name, net - unclaimed, waiting_before)
        sold_on = start + relativedelta(months=end)
        long_held = sold_on > contract_date + relativedelta(years=1)
        discount = 0.5 if long_held else 0.0
        claimed = claimed_old + claimed_new
        whole_gain = received - (cost_base - claimed)

        tax_on = partial(gain_tax, other_income_cents + added, tax_year=name, rental_losses=losses, discount=discount)

        if name < REFORM_YEAR or not long_held:
            sale = tax_on(whole_gain, 0.0)
        else:
            held_new = end - before_reform
            index_factor = (1 + inflation_rate) ** (held_new / 12)
            if before_reform:
                # The value on 1 July 2027 ends the old gain and is the cost base of the new one.
                middle = value_after(before_reform)
                sale = tax_on(middle - (cost_base - claimed_old), real_gain(received, middle - claimed_new, index_factor))
            else:
                sale = tax_on(0.0, real_gain(received, cost_base - claimed, index_factor))
            if new_build:  # the first owner of a new build picks whichever method is cheaper
                sale = min(sale, tax_on(whole_gain, 0.0), key=lambda option: option["tax"])

        sale_tax = sale["tax"] + sale_year_tax - tax
        balance = schedule[min(end, len(schedule)) - 1]["closing_cents"] if schedule else 0
        in_hand = received - balance - sale_tax
        profit = in_hand + cumulative - cash_needed
        held = np.append(-cash_needed, flows[:end])
        held[-1] += in_hand
        when = np.append(0.0, times[:end])
        put_in = cash_needed + sum(-r["after_tax_cents"] for r in rows if r["after_tax_cents"] < 0) + max(0.0, tax - before_tax)
        rate = internal_rate(held, when) if cash_needed > 0 else None
        saved = -held.copy()
        saved[-1] += in_hand
        savings_balance = float(np.sum(saved * (1 + savings) ** (end / 12 - when)))

        rows.append({
            "tax_year": name,
            "months": count,
            "rent_cents": income,
            "deductions": deductions,
            "taxable_cents": net,
            "tax_cents": tax,
            "waiting_losses_cents": waiting,
            "before_tax_cents": before_tax,
            "after_tax_cents": before_tax - tax,
            "cumulative_cents": cumulative,
            "sale": {
                "price_cents": price,
                "selling_costs_cents": selling,
                "loan_repaid_cents": balance,
                "taxable_gain_cents": sale["taxable_gain"],
                "tax_cents": sale_tax,
                "in_hand_cents": in_hand,
                "cash_put_in_cents": put_in,
                "profit_cents": profit,
                "profit_today_cents": profit / (1 + inflation_rate) ** (end / 12),
                "roi": profit / put_in if put_in > 0 else None,
                "annual_return": rate,
                "real_annual_return": None if rate is None else (1 + rate) / (1 + inflation_rate) - 1,
                "ahead_of_savings_cents": in_hand - savings_balance,
            },
        })
        first = end

    return _rounded({
        "upfront": upfront,
        "cash_needed_cents": cash_needed,
        "savings_rate_after_tax": savings,
        "losses_quarantined": losses_are_quarantined(REFORM_YEAR, contract_date, new_build),
        "duty_deductible": duty_is_deductible,
        "tax_years": rows,
    })


def _rounded(item):
    """Round every *_cents value to a whole cent, at any depth."""
    if isinstance(item, list):
        return [_rounded(each) for each in item]
    if isinstance(item, dict):
        return {k: round(v) if k.endswith("_cents") else _rounded(v) for k, v in item.items()}
    return item
