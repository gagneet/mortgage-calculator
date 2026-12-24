# @featuretrace:property-analysis — cash to buy, tax each year, and the result of selling in any year
# Layer: domain
# Data flow: analyse_property() -> after_tax() -> person(), total_tax(), gain_tax()
# Related: backend/app/calculations/tax.py, backend/app/calculations/property.py, backend/tests/test_tax.py
"""After-tax cash flow and the real return on the cash put in, by tax year (1 July to 30 June).

Inputs and results are cents. Working figures are floats and are rounded once, on the way out.
"""
from datetime import date
from typing import Callable, Optional

import numpy as np

from app.calculations.ledger import Ledger, total_by
from app.calculations.loan import due_dates
from app.calculations.tax import REFORM_YEAR, gain_tax, losses_are_quarantined, real_gain, total_tax

BUILDING_LIFE_YEARS = 40  # capital works are claimed at 2.5% a year
BORROWING_MONTHS = 60


def internal_rates(flows: np.ndarray, years: np.ndarray) -> list[Optional[float]]:
    """Annual rate at which each row of dated flows is worth nothing today (Excel XIRR), or None if there isn't one.

    Bisection on every row at once, because numpy-financial's irr finds every root of a 360-degree polynomial.
    """
    def value(rate: np.ndarray) -> np.ndarray:
        return np.einsum("ij,ij->i", flows, np.exp(-np.log1p(rate)[:, None] * years))

    low, high = np.full(len(flows), -0.95), np.full(len(flows), 1.0)
    found = (value(low) > 0) & (value(high) < 0)
    for _ in range(36):  # to within 1e-10
        middle = (low + high) / 2
        above = value(middle) > 0
        low, high = np.where(above, middle, low), np.where(above, high, middle)
    return [float(rate) if ok else None for rate, ok in zip(low, found, strict=True)]


def _depreciate(cost: float, life_years: float, diminishing: bool, months: list[int]) -> list[float]:
    """Decline in value for each tax year, given the months in use in each."""
    left, claims = float(cost), []
    for count in months:
        yearly = left * 2 / life_years if diminishing else cost / life_years
        claims.append(min(left, yearly * count / 12))
        left -= claims[-1]
    return claims


def _rental_tax(income: float, name: int, net: float, waiting: float, quarantined: bool, rate: Optional[float] = None) -> tuple[float, float, float]:
    """Income one owner's share adds, the tax on it (negative is a saving), and that owner's losses still waiting.

    With a `rate`, every dollar is taxed at it and the income isn't used.
    """
    if net > 0:
        used = min(net, waiting)
        net, waiting = net - used, waiting - used
    elif quarantined:
        net, waiting = 0.0, waiting - net
    if rate is not None:
        return net, net * rate, waiting
    return net, total_tax(income + net, name) - total_tax(income, name), waiting


def after_tax(
    *,
    ledger: Ledger,
    value_on: Callable[[date], float],
    start: date,
    price_cents: int,
    loan_cents: int,
    loan_fees_cents: int,
    lmi_cents: int,
    lmi_borrowed_cents: int,
    offset_cents: int,
    duty_cents: int,
    duty_is_deductible: bool,
    legal_cents: int,
    inspection_cents: int,
    registration_cents: int,
    searches_cents: int,
    adjustments_cents: int,
    building_work_cents: int,
    removable_items_cents: int,
    building_work_in_report: bool,
    removable_items_in_report: bool,
    furnishings_cents: int,
    rebate_cents: int,
    contract_date: date,
    new_build: bool,
    owners: list[dict],
    construction_cost_cents: int,
    building_age_years: int,
    fixtures_cents: int,
    asset_life_years: float,
    diminishing: bool,
    schedule: list[dict],
    selling_rate: float,
    selling_fixed_cents: int,
    inflation_rate: float,
    savings_rate: float,
) -> dict:
    """Tax each year and the result of selling at the end of each tax year.

    `ledger` comes from analyse() and `start` is settlement. Tax is counted in the year it relates to, and other
    income stays level. Each owner is taxed on their share. Fixtures already in an established home can't be
    claimed (bought after 9 May 2017).

    The ATO's rental properties guide treats duty, legal costs and searches on the purchase as part of the cost
    base, and lenders mortgage insurance and loan fees as borrowing expenses claimed over five years:
    https://www.ato.gov.au/law/view/print?DocID=SAV%2FRENTAL%2F00001&PiT=99991231235958
    Structural work before the first tenant is claimed at 2.5% a year. It doesn't spell out settlement adjustments:
    they are deducted as the rates, water and strata they repay.
    """
    borrowing = loan_fees_cents + lmi_cents
    upfront = {
        "deposit_cents": price_cents - loan_cents, "stamp_duty_cents": duty_cents, "registration_cents": registration_cents,
        "legal_cents": legal_cents, "inspection_cents": inspection_cents, "searches_cents": searches_cents,
        "adjustments_cents": adjustments_cents, "loan_fees_cents": loan_fees_cents, "lmi_cents": lmi_cents,
        "lmi_borrowed_cents": -lmi_borrowed_cents, "building_work_cents": building_work_cents,
        "removable_items_cents": removable_items_cents, "furnishings_cents": furnishings_cents, "rebate_cents": -rebate_cents,
    }
    cash_needed = sum(upfront.values())

    def by_year(values: np.ndarray) -> list[int]:
        return list(total_by(ledger.tax_years, values).values())

    term = len(ledger.starts)
    names, counts = np.unique(ledger.tax_years, return_counts=True)
    spans = list(zip(names.tolist(), counts.tolist(), strict=True))
    lasts = np.cumsum(counts) - 1
    before_tax = by_year(ledger.cash_flow)
    rent, interest, principal, lump = (by_year(v) for v in (ledger.rent, ledger.interest, ledger.principal, ledger.lump_sum))
    costs = {name: by_year(values) for name, values in ledger.costs.items()}
    running = by_year(np.rint(ledger.total_costs * ledger.deductible))
    tax_interest = by_year(ledger.tax_interest)

    # Building and fixtures are claimed from the month the property can first be rented.
    idle = int(np.sum(ledger.deductible == 0))
    in_use = [max(0, int(last) + 1 - max(int(last) + 1 - count, idle)) for last, count in zip(lasts, counts, strict=True)]
    building_months = max(0, BUILDING_LIFE_YEARS - building_age_years) * 12

    def building_claim(cost: float, first: int, end: int, limit: int) -> float:
        return cost / (BUILDING_LIFE_YEARS * 12) * max(0, min(end, limit) - max(first, idle))

    def reported(report: list[dict]) -> list[tuple[float, float]]:
        # Without a split, the whole claim is treated as building, which comes off the cost base on sale.
        chosen = {y["tax_year"]: (y["diminishing_cents" if diminishing else "prime_cents"], y["building_cents"]) for y in report}
        out = []
        for name, _ in spans:
            claim, part = chosen.get(name, (0, None))
            part = claim if part is None else min(part, claim)
            out.append((part, claim - part))
        return out

    if schedule:
        claims = reported(schedule)
    else:
        fixtures = _depreciate(fixtures_cents if new_build else 0, asset_life_years, diminishing, in_use)
        claims = [
            (building_claim(construction_cost_cents, last + 1 - count, last + 1, building_months), fixture)
            for last, count, fixture in zip(lasts.tolist(), counts.tolist(), fixtures, strict=True)
        ]
    # An owner's own report is used as it is. An owner without one claims their share of the whole property's.
    # ponytail: a sale still splits the cost base by share, so owners whose claims differ need their accountant's figure.
    extra = [[0.0] * len(owners) for _ in spans]  # what each owner claims beyond their share
    if any(o["schedule"] for o in owners):
        each_owner = [reported(o["schedule"]) if o["schedule"] else [(b * o["share"], f * o["share"]) for b, f in claims] for o in owners]
        claims = [(sum(c[0] for c in year), sum(c[1] for c in year)) for year in zip(*each_owner, strict=True)]
        extra = [[sum(own[k]) - sum(claims[k]) * o["share"] for own, o in zip(each_owner, owners, strict=True)] for k in range(len(spans))]
        schedule = [*schedule, *(year for o in owners for year in o["schedule"])]
    # What the report already covers isn't claimed again, though it was still paid for.
    work_claimed = 0 if schedule and building_work_in_report else building_work_cents
    items_claimed = 0 if schedule and removable_items_in_report else removable_items_cents
    furniture = _depreciate(furnishings_cents + items_claimed, asset_life_years, diminishing, in_use)
    borrowing_months = min(BORROWING_MONTHS, term)

    cost_base = price_cents - rebate_cents + legal_cents + inspection_cents + registration_cents + searches_cents + building_work_cents
    if not duty_is_deductible:
        cost_base += duty_cents

    # The savings comparison taxes interest at each owner's own rate, weighted by share.
    marginal = sum(
        o["share"] * (o["tax_rate"] if o["tax_rate"] is not None else
                      (total_tax(o["other_income_cents"] + 10_000, REFORM_YEAR) - total_tax(o["other_income_cents"], REFORM_YEAR)) / 10_000)
        for o in owners)
    savings = savings_rate * (1 - marginal)

    ended = due_dates(start, term + 1)[-1]
    after = [min(ended, date(name, 6, 30)) for name in names.tolist()]
    reform = date(REFORM_YEAR - 1, 7, 1)
    flows = ledger.cash_flow.astype(float)
    deposits = np.diff(np.append(offset_cents, ledger.offset)).astype(float)  # still the owner's money
    rows, waiting = [], [0.0] * len(owners)
    first, cumulative, interest_so_far = 0, 0.0, 0
    claimed_old = claimed_new = 0.0  # building and fixture claims, which come off the cost base
    put_in = float(cash_needed + offset_cents)
    for index, (name, count) in enumerate(spans):
        end = first + count
        building, fixture = claims[index]
        building += building_claim(work_claimed, first, end, BUILDING_LIFE_YEARS * 12 + idle)
        deductions = {
            "running_costs_cents": running[index] + (adjustments_cents if index == 0 else 0),
            "interest_cents": tax_interest[index],
            "loan_costs_cents": borrowing / borrowing_months * max(0, min(end, borrowing_months) - first),
            "building_cents": building,
            "fixtures_cents": fixture + furniture[index],
            "stamp_duty_cents": duty_cents if duty_is_deductible and index == 0 else 0,
        }
        net = rent[index] - sum(deductions.values())
        quarantined = losses_are_quarantined(name, contract_date, new_build)
        waiting_before = waiting
        taxed = [_rental_tax(o["other_income_cents"], name, net * o["share"] - more, w, quarantined, o["tax_rate"])
                 for o, w, more in zip(owners, waiting_before, extra[index], strict=True)]
        tax = sum(each[1] for each in taxed)
        waiting = [each[2] for each in taxed]
        cash = before_tax[index]
        flows[end - 1] -= tax
        cumulative += cash - tax
        interest_so_far += interest[index]
        if name < REFORM_YEAR:
            claimed_old += building + fixture
        else:
            claimed_new += building + fixture

        # Sell on the last day of this tax year. The month that crosses 30 June has its repayment in July, which
        # someone who has sold doesn't make, so it is taken back out. Loan costs not yet claimed are deducted now.
        sold_on = after[index]
        price = value_on(sold_on)
        selling = price * selling_rate + selling_fixed_cents * (1 + inflation_rate) ** (end / 12)
        received = price - selling
        unclaimed = borrowing - borrowing / borrowing_months * min(end, borrowing_months)
        long_held = (sold_on.year, sold_on.month, sold_on.day) > (contract_date.year + 1, contract_date.month, contract_date.day)
        discount = 0.5 if long_held else 0.0
        claimed = claimed_old + claimed_new
        whole_gain = received - (cost_base - claimed)
        if name < REFORM_YEAR or not long_held:
            gains = [(whole_gain, 0.0)]
        else:
            bought_before = start < reform
            index_factor = (1 + inflation_rate) ** (_years_between(max(start, reform), sold_on))
            if bought_before:
                # The value on 1 July 2027 ends the old gain and is the cost base of the new one.
                middle = value_on(reform)
                gains = [(middle - (cost_base - claimed_old), real_gain(received, middle - claimed_new, index_factor))]
            else:
                gains = [(0.0, real_gain(received, cost_base - claimed, index_factor))]
            if new_build:  # the first owner of a new build picks whichever method is cheaper
                gains.append((whole_gain, 0.0))

        sale_tax = -tax
        taxable_gain = 0.0
        for owner, held, more in zip(owners, waiting_before, extra[index], strict=True):
            share, income = owner["share"], owner["other_income_cents"]
            added, sale_year_tax, losses = _rental_tax(income, name, (net - unclaimed) * share - more, held, quarantined, owner["tax_rate"])
            sale = min(
                (gain_tax(income + added, old * share, new * share, name, rental_losses=losses, discount=discount, rate=owner["tax_rate"]) for old, new in gains),
                key=lambda option: option["tax"])
            sale_tax += sale["tax"] + sale_year_tax
            taxable_gain += sale["taxable_gain"]

        kept = int(ledger.offset[end - 1])
        balance, owing, last = ledger.owed_on(sold_on)
        later = slice(last + 1, end)
        not_paid = int(sum(each[later].sum() for each in (ledger.interest, ledger.principal, ledger.lump_sum)))
        not_paid -= int(ledger.by_june[later].sum())
        in_hand = received - balance - owing - sale_tax + kept
        profit = in_hand + cumulative + not_paid - cash_needed - kept
        put_in += float(deposits[first:end].sum()) + max(0.0, tax - cash)
        rows.append({
            "tax_year": name,
            "date": sold_on.isoformat(),
            "months": count,
            "rent_cents": rent[index],
            "costs": {key: values[index] for key, values in costs.items()},
            "total_costs_cents": sum(values[index] for values in costs.values()),
            "interest_cents": interest[index],
            "principal_cents": principal[index],
            "lump_sum_cents": lump[index],
            "annual_rate": float(ledger.annual_rate[end - 1]),
            "loan_balance_cents": balance,
            "property_value_cents": price,
            "interest_so_far_cents": interest_so_far,
            "actual": bool(ledger.actual[first:end].all()),
            "deductions": deductions,
            "taxable_cents": net,
            "tax_cents": tax,
            "waiting_losses_cents": sum(waiting),
            "owners": [{"share": o["share"], "tax_cents": each[1], "waiting_losses_cents": each[2],
                        "depreciation_cents": (building + fixture + furniture[index]) * o["share"] + more}
                       for o, each, more in zip(owners, taxed, extra[index], strict=True)],
            "before_tax_cents": cash,
            "after_tax_cents": cash - tax,
            "cumulative_cents": cumulative,
            "sale": {
                "price_cents": price,
                "selling_costs_cents": selling,
                "loan_repaid_cents": balance + owing,
                "not_paid_cents": not_paid,
                "offset_cents": kept,
                "taxable_gain_cents": taxable_gain,
                "tax_cents": sale_tax,
                "in_hand_cents": in_hand,
                "cash_put_in_cents": put_in,
                "profit_cents": profit,
                "profit_today_cents": profit / (1 + inflation_rate) ** (end / 12),
                "roi": profit / put_in if put_in > 0 else None,
            },
        })
        first = end

    # One row of cash flows for each year of sale: what went in and out until then, then the cash in hand.
    when = np.arange(term + 1) / 12
    until = lasts + 1
    received = np.array([row["sale"]["in_hand_cents"] + row["sale"]["not_paid_cents"] for row in rows])
    held = np.where(when * 12 <= until[:, None], np.append(-cash_needed - offset_cents, flows - deposits), 0.0)
    saved = -np.sum(held * np.exp(np.log1p(savings) * np.maximum(0, until[:, None] / 12 - when)), axis=1)
    held[np.arange(len(rows)), until] += received
    rates = internal_rates(held, when) if cash_needed + offset_cents > 0 else [None] * len(rows)
    for row, rate, balance, got in zip(rows, rates, saved, received.tolist(), strict=True):
        row["sale"] |= {
            "annual_return": rate,
            "real_annual_return": None if rate is None else (1 + rate) / (1 + inflation_rate) - 1,
            "ahead_of_savings_cents": got - float(balance),
        }

    return _rounded({
        "upfront": upfront,
        "cash_needed_cents": cash_needed,
        "savings_rate_after_tax": savings,
        "losses_quarantined": losses_are_quarantined(REFORM_YEAR, contract_date, new_build),
        "duty_deductible": duty_is_deductible,
        "break_even_tax_year": next((r["tax_year"] for r in rows if r["before_tax_cents"] >= 0), None),
        "tax_years": rows,
    })


def _years_between(start: date, end: date) -> float:
    """Years between two days, counting whole months as twelfths."""
    return ((end.year - start.year) * 12 + end.month - start.month + (end.day - start.day) / 31) / 12


def _rounded(item):
    """Round every *_cents value to a whole cent, at any depth."""
    if isinstance(item, list):
        return [_rounded(each) for each in item]
    if isinstance(item, dict):
        return {k: round(v) if k.endswith("_cents") else _rounded(v) for k, v in item.items()}
    return item
