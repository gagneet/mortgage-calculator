# @featuretrace:property-analysis — holding costs by dwelling and state, and the yearly projection
# Layer: domain
# Data flow: POST /api/property/analyse -> analyse() -> amortise(), land_tax_cents() -> Ledger
# Related: backend/app/routes/property.py, backend/app/calculations/loan.py, backend/app/calculations/ledger.py
"""Holding costs by dwelling type and state, and the year-by-year investment projection.

All money is integer cents. The dwelling defaults are indicative starting points that the user
overrides with their own notices; the land tax scales are the published ones (see LAND_TAX).
"""
from bisect import bisect_left
from datetime import date
from typing import Callable, Mapping, Optional, Sequence

import numpy as np

from app.calculations.ledger import Ledger, cost_months, interest_by_accrual, interest_by_charge, rent_months, rented_share, spread_by, tax_year, total_by, weekly_rent, with_actuals
from app.calculations.loan import amortise, due_dates, monthly_payment, rate_including_fees, summarise
from app.calculations.payoff import finish_in, loans_today, rate_today, standing
from app.calculations.tracker import known_months

WEEKS_PER_YEAR = 52
COSTS = ("strata", "council_rates", "water_sewerage", "insurance", "maintenance")


def _dwelling(label: str, land_share: float, *annual_dollars: int) -> dict:
    costs = {f"{name}_cents": dollars * 100 for name, dollars in zip(COSTS, annual_dollars, strict=True)}
    return {"label": label, "land_share": land_share, "annual_costs": costs}


# Typical annual costs in dollars, in COSTS order. Building insurance is inside strata levies for
# strata dwellings, so their insurance figure is landlord cover only.
DWELLINGS = {
    "house": _dwelling("House", 0.65, 0, 2400, 1000, 2000, 3500),
    "townhouse": _dwelling("Townhouse", 0.40, 2500, 1800, 900, 500, 2000),
    "villa": _dwelling("Villa", 0.45, 1800, 1900, 900, 500, 2200),
    "apartment": _dwelling("Apartment", 0.15, 4000, 1500, 750, 450, 800),
    "unit": _dwelling("Unit", 0.30, 3200, 1600, 800, 450, 1200),
}

# Land tax for an individual resident owner: (land value above, base tax, marginal rate), in dollars.
# UPDATE YEARLY. `first_year` is the tax year of the oldest scale here; earlier years use it too. Excludes trust, company, foreign-owner and Perth metropolitan region surcharges.
LAND_TAX = {
    "ACT": {
        "label": "Australian Capital Territory", "period": "from 1 July 2026",
        "source": "https://www.revenue.act.gov.au/rates-and-property-charges/land-tax/how-land-tax-is-calculated",
        # The fixed charge by the year it starts in. The marginal rates were the same in all three years:
        # explanatory statements db_72945 (2025-26) and db_74754 (2026-27) on legislation.act.gov.au.
        "first_year": 2025, "fixed_by_year": {2024: 1612, 2025: 1693, 2026: 1778},
        # Base amounts are the variable charge plus the latest fixed one. Only the variable charge is multiplied by a
        # unit's entitlement: the source says so, and says the opposite for a rented granny flat.
        "bands": [(0, 1778, 0.0054), (150_000, 2588, 0.0064), (275_000, 3388, 0.0124),
                  (1_000_000, 12_378, 0.0125), (2_000_000, 24_878, 0.0126)],
    },
    "NSW": {
        "label": "New South Wales", "first_year": 2027, "period": "2027 land tax year",
        "source": "https://www.revenue.nsw.gov.au/taxes-duties-levies-royalties/land-tax/understanding-land-tax/thresholds-and-rates",
        "bands": [(1_075_000, 100, 0.016), (6_571_000, 88_036, 0.02)],
    },
    "NT": {"label": "Northern Territory", "first_year": 0, "period": "no land tax", "source": None, "bands": []},
    "QLD": {
        "label": "Queensland", "first_year": 2027, "period": "current published scale",
        "source": "https://qro.qld.gov.au/land-tax/calculate/individual/",
        "bands": [(599_999, 500, 0.01), (1_000_000, 4500, 0.0165), (3_000_000, 37_500, 0.0125),
                  (5_000_000, 62_500, 0.0175), (10_000_000, 150_000, 0.0225)],
    },
    "SA": {
        "label": "South Australia", "first_year": 2027, "period": "2026-27",
        "source": "https://www.revenuesa.sa.gov.au/landtax/rates-and-thresholds",
        "bands": [(936_000, 0, 0.005), (1_504_000, 2840, 0.01), (2_188_000, 9680, 0.02), (3_504_000, 36_000, 0.024)],
    },
    "TAS": {
        "label": "Tasmania", "first_year": 2026, "period": "from 1 July 2025",
        "source": "https://www.sro.tas.gov.au/land-tax/rates-of-land-tax",
        "bands": [(124_999, 50, 0.0045), (500_000, 1737.5, 0.015)],
    },
    "VIC": {
        "label": "Victoria", "first_year": 2027, "period": "2027 land tax year",
        "source": "https://www.sro.vic.gov.au/land-tax-current-rates",
        "bands": [(49_999, 500, 0), (100_000, 975, 0), (300_000, 1350, 0.003), (600_000, 2250, 0.006),
                  (1_000_000, 4650, 0.009), (1_800_000, 11_850, 0.0165), (3_000_000, 31_650, 0.0265)],
    },
    "WA": {
        "label": "Western Australia", "first_year": 2027, "period": "current published scale",
        "source": "https://www.wa.gov.au/organisation/department-of-treasury-and-finance/land-tax-assessment",
        "bands": [(300_000, 300, 0), (420_000, 300, 0.0025), (1_000_000, 1750, 0.009), (1_800_000, 8950, 0.018),
                  (5_000_000, 66_550, 0.02), (11_000_000, 186_550, 0.0267)],
    },
}


def land_tax_cents(state: str, land_value_cents: int, entitlement: float = 1.0, year: Optional[int] = None, growth: float = 0.0) -> int:
    """Annual land tax if this is the owner's only taxable land in the state.

    For an ACT unit, give the whole block's value and the unit's entitlement. `year` is a tax year, or the latest
    scale when missing. The ACT's fixed charge rises by `growth` a year after the last one published.
    """
    charges = LAND_TAX[state].get("fixed_by_year", {0: 0})
    first, latest = min(charges), max(charges)
    starts = latest if year is None else max(first, year - 1)
    fixed = charges[min(starts, latest)] * 100 * (1 + growth) ** max(0, starts - latest)
    tax = 0.0
    for above, base, rate in LAND_TAX[state]["bands"]:
        if land_value_cents <= above * 100:
            break
        tax = base * 100 + (land_value_cents - above * 100) * rate
    return round(fixed + (tax - charges[latest] * 100) * entitlement) if tax else 0


def standard_costs(annual_costs: Mapping[str, int]) -> list[dict]:
    """The five usual costs as cost lines, spread evenly over the year."""
    return [{"id": name.removesuffix("_cents"), "amount_cents": cents} for name, cents in annual_costs.items()]


def _loan_part(loan: Mapping, due: Sequence[date], funded: date) -> dict:
    """Every version of one part of the loan: as entered, on required repayments only, and without rate changes."""
    borrowed, rate, term, start = loan["borrowed_cents"], loan["annual_rate"], loan["term_months"], loan["start_date"]
    known, lumps, changes = {}, list(loan["lump_sums"]), list(loan["rate_changes"])
    statement = loan["statement"]
    if statement:
        known, late = known_months(statement["opening_cents"], statement["opened"], statement["rows"], due[:term], borrowed)
        lumps = [x for x in lumps if (x.get("date") or due[min(x["month"], term) - 1]) > statement["opened"]] + late
        done = max(known, default=0)
        # Lump sums planned inside the statement's months are already in its rows.
        lumps = [x for x in lumps if x in late or (bisect_left(due, x["date"]) + 1 if x.get("date") else x["month"]) > done]
        told = [{"date": r["date"], "rate": r["rate"]} for r in statement["rows"] if r["type"] == "rate_change"]
        taken = {bisect_left(due, t["date"]) + 1: t["date"] for t in sorted(told, key=lambda t: t["date"])}
        # The statement's rate wins in its month, unless a later one is dated after it.
        changes = [c for c in changes if (bisect_left(due, c["date"]) + 1 if c.get("date") else c["month"]) not in taken
                   or (c.get("date") and c["date"] > taken[bisect_left(due, c["date"]) + 1])] + told
    base = {"interest_basis": "daily" if loan["daily"] else "monthly", "interest_only_months": loan["interest_only_months"], "funded": funded}
    paying = base | {
        "repayment_mode": loan["repayment_mode"], "repayment_cents": loan["repayment_cents"], "lump_sums": lumps,
        "frequency": loan["frequency"], "accelerated": loan["accelerated"], "known": known, "minimums": loan["minimums"], "pay_changes": loan["pay_changes"],
    }
    offset = {"offset_cents": loan["offset_cents"], "offset_monthly_cents": loan["offset_monthly_cents"]}

    scheduled = amortise(borrowed, rate, term, start, changes, **base)
    # Each extra run is skipped when it would give the same answer.
    plain = amortise(borrowed, rate, term, start, **base) if changes else scheduled
    extra = bool(loan["extra_monthly_cents"] or loan["repayment_cents"] or loan["minimums"] or loan["pay_changes"] or lumps or known or any(offset.values())
                 or loan["frequency"] != "monthly" or (loan["repayment_mode"] == "hold" and changes))
    rows = amortise(borrowed, rate, term, start, changes, loan["extra_monthly_cents"], **paying, **offset) if extra else scheduled
    bare = amortise(borrowed, rate, term, start, changes, loan["extra_monthly_cents"], **paying) if any(offset.values()) else rows
    return {"rows": rows, "scheduled": scheduled, "plain": plain, "charged": {month: fact.get("charged") for month, fact in known.items()}, "offset_saves": sum(r["interest_cents"] for r in bare) - sum(r["interest_cents"] for r in rows)}


def _together(parts: list[dict]) -> dict:
    """Summaries of loan parts added up. The combined loan is clear when its last part is."""
    if len(parts) == 1:
        return parts[0]
    out = {key: sum(p[key] or 0 for p in parts) for key in parts[0]}
    out["months"] = max(p["months"] for p in parts)
    if all(p["payment_after_interest_only_cents"] is None for p in parts):
        out["payment_after_interest_only_cents"] = None
    else:
        out["payment_after_interest_only_cents"] = sum(p["payment_after_interest_only_cents"] or p["first_payment_cents"] for p in parts)
    return out


def _column(parts: list[dict], which: str, name: str, months: int, *, hold_last: bool = False) -> np.ndarray:
    """One figure added over the loan's parts, for every month of the longest term."""
    out = np.zeros(months, dtype=np.int64)
    for part in parts:
        values = [row[name] for row in part[which]]
        out[:len(values)] += np.array(values, dtype=np.int64)
        if hold_last and values:
            out[len(values):] += values[-1]
    return out


def analyse(
    *,
    state: str,
    price_cents: int,
    land_value_cents: int,
    entitlement: float,
    land_growth_rate: float,
    value_on: Callable[[date], float],
    loans: list[dict],
    settled: date,
    rented_from: date,
    as_of: date,
    rents: list[dict],
    rent_paid: str,
    vacancy_weeks: float,
    management_rate: float,
    management_changes: list[dict],
    management_actuals: Mapping[int, int],
    management_forecast: str,
    letting_fee_weeks: float,
    renewal_fee_weeks: float,
    new_tenant_every_years: int,
    rent_growth_rate: float,
    cost_lines: list[dict],
    land_tax_applies: bool,
    land_tax_override_cents: Optional[int],
    land_tax_actuals: Mapping[int, int],
    land_tax_forecast: str,
    interest_method: Optional[str],
    cost_growth_rate: float,
) -> tuple[dict, Ledger]:
    """Project the loan, holding costs, cash flow and equity for every month of the longest loan term.

    Money in and out is integer cents. Income and costs continue after extras clear the loan, and a
    part year at the end is charged pro rata. Figures are before income tax: after_tax() adds it.
    """
    term = max(loan["term_months"] for loan in loans)
    ends = due_dates(loans[0]["start_date"], term)
    starts = due_dates(settled, term)
    parts = [_loan_part(loan, ends, settled) for loan in loans]
    tax_years = np.array([tax_year(day) for day in starts])
    loan_years = np.arange(term) // 12 + 1
    this_tax_year = tax_year(as_of)

    rent = sum((
        rent_months(each, starts, ends, tax_years, vacancy_weeks=vacancy_weeks, growth_rate=rent_growth_rate, paid=rent_paid,
                    rented_from=rented_from, now=this_tax_year)
        for each in rents
    ), np.zeros(term, dtype=np.int64))
    costs = {f"{line['id']}_cents": cost_months(line, starts, tax_years, cost_growth_rate, as_of) for line in cost_lines}
    management, land_tax, letting = (np.zeros(term, dtype=np.int64) for _ in range(3))
    # ponytail: a new agent starts with the first month of ownership that begins on or after the date. Split that month if it matters.
    fee_rates, new_rates = np.full(term, management_rate), []
    for change in sorted(management_changes, key=lambda c: c["date"]):
        new_rates.append(bisect_left(starts, change["date"]))
        fee_rates[new_rates[-1]:] = change["rate"]
    yearly_tax = np.zeros(term)  # land tax at each month's yearly rate
    for first in range(0, term, 12):
        year = slice(first, first + 12)
        count = len(starts[year])
        here = fee_rates[year]
        fee = sum(int(rent[year][here == rate].sum()) * rate for rate in np.unique(here).tolist())
        management[year] = spread_by(round(fee), rent[year] * (here / (here.max() or 1)))
        if not land_tax_applies:
            continue
        if land_tax_override_cents is not None:
            taxes = [land_tax_override_cents * (1 + cost_growth_rate) ** (first // 12)] * count
        else:
            # ponytail: today's thresholds are held while land grows; index them if the states start to.
            land = round(land_value_cents * (1 + land_growth_rate) ** (first // 12))
            scale = {name: land_tax_cents(state, land, entitlement, name, cost_growth_rate) for name in set(tax_years[year].tolist())}
            taxes = [scale[name] for name in tax_years[year].tolist()]
        yearly_tax[year] = taxes
    for name in np.unique(tax_years):  # rounded by tax year, so a whole one is the amount on the notice
        here = tax_years == name
        land_tax[here] = spread_by(round(yearly_tax[here].sum() / 12), yearly_tax[here])
    land_tax = with_actuals(land_tax, land_tax_actuals, tax_years, forecast=land_tax_forecast, now=this_tax_year)
    management = with_actuals(management, management_actuals, tax_years, forecast=management_forecast, now=this_tax_year, resets=new_rates)
    let = rented_share(starts, ends, rented_from)
    if let.any():
        for lease, month in enumerate(range(int(np.argmax(let > 0)), term, 12)):
            weeks = renewal_fee_weeks if lease % new_tenant_every_years else letting_fee_weeks
            letting[month] = round(sum(weekly_rent(each, starts[month], month // 12, rent_growth_rate) for each in rents) * weeks)
    bank_fees = np.zeros(term, dtype=np.int64)
    for loan, part in zip(loans, parts, strict=True):
        bank_fees[:len(part["rows"])] += loan["bank_fee_monthly_cents"]
    costs |= {"management_cents": management, "letting_cents": letting, "land_tax_cents": land_tax, "bank_fees_cents": bank_fees}

    interest = _column(parts, "rows", "interest_cents", term)
    tax_interest = np.zeros(term, dtype=np.int64)
    for loan, part in zip(loans, parts, strict=True):
        # A loan with a statement follows the bank's yearly summary, which counts interest when it is charged.
        method = interest_method or ("accrued" if loan["daily"] and not loan["statement"] else "charged" if loan["statement"] else None)
        deducted = np.rint(_column([part], "rows", "interest_cents", term) * let)
        if method == "accrued":
            deducted = interest_by_accrual(deducted, starts, ends, tax_years)
        elif method == "charged":
            deducted = interest_by_charge(deducted.astype(np.int64), ends, tax_years, part["charged"])
        tax_interest += deducted.astype(np.int64)
    closing = _column(parts, "rows", "closing_cents", term)
    owed = [np.array([r["opening_cents"] for r in p["rows"]] + [0] * (term - len(p["rows"]))) for p in parts]
    rates = [np.array([r["annual_rate"] for r in p["rows"]] + [0.0] * (term - len(p["rows"]))) for p in parts]
    ledger = Ledger(
        starts=starts, ends=ends, tax_years=tax_years, loan_years=loan_years, rent=rent, costs=costs, interest=interest, deductible=let,
        tax_interest=tax_interest, by_june=_column(parts, "rows", "by_june_cents", term),
        principal=_column(parts, "rows", "principal_cents", term),
        lump_sum=_column(parts, "rows", "lump_sum_cents", term),
        required=_column(parts, "rows", "required_cents", term),
        closing=closing,
        scheduled=_column(parts, "scheduled", "closing_cents", term),
        offset=_column(parts, "rows", "offset_cents", term, hold_last=True),
        value=np.array([round(value_on(day)) for day in _month_ends(starts, settled, term)], dtype=np.int64),
        # Parts at different rates are averaged by what is owed on each.
        annual_rate=sum(o * r for o, r in zip(owed, rates, strict=True)) / np.maximum(1, sum(owed)),
        actual=np.array([any(k < len(p["rows"]) and p["rows"][k]["actual"] for p in parts) for k in range(term)]),
    )

    years = _years(ledger)
    now = max(0, bisect_left(ends, as_of) - 1)  # the last repayment made, or the first one
    now = min(now, term - 1)
    current = years[now // 12]
    owing = loans_today(loans, parts, now, ends[0] < as_of, as_of)
    summaries = {
        name: [summarise(p[which], loan["interest_only_months"]) for p, loan in zip(parts, loans, strict=True)]
        for name, which in (("without_changes", "plain"), ("scheduled", "scheduled"), ("actual", "rows"))
    }
    combined = {name: _together(each) for name, each in summaries.items()}
    amount = sum(loan["amount_cents"] for loan in loans)
    borrowed = sum(loan["borrowed_cents"] for loan in loans)
    including = [rate_including_fees(l["borrowed_cents"], l["annual_rate"], l["term_months"], l["fees_cents"]) for l in loans]
    first = years[0]
    first_year_part = min(12, term) / 12
    operating_income = first["rent_cents"] - first["total_costs_cents"]
    return {
        "loan": combined | {
            "rate_including_fees": including[0] if len(loans) == 1 else None,
            "lvr": amount / price_cents,
            "lvr_with_fees": borrowed / price_cents,
            "borrowed_cents": borrowed,
            "offset_saves_cents": sum(p["offset_saves"] for p in parts),
            "paid_off": max((p["rows"][-1]["date"] for p in parts if p["rows"]), default=None),
        },
        "loans": [
            {name: each[k] for name, each in summaries.items()} | {
                "rate_including_fees": including[k], "borrowed_cents": loans[k]["borrowed_cents"],
                "paid_off": p["rows"][-1]["date"] if p["rows"] else None,
            }
            for k, p in enumerate(parts)
        ],
        "yields": {
            "gross": sum(each["weekly_cents"] for each in rents) * WEEKS_PER_YEAR / price_cents,
            # Bank fees are a cost of the loan, so they aren't part of the net yield.
            "net": (operating_income + first["costs"]["bank_fees_cents"]) / first_year_part / price_cents,
        },
        "break_even_year": next((y["year"] for y in years if y["cash_flow_cents"] >= 0), None),
        "as_of": {
            "date": as_of.isoformat(), "started": ends[0] < as_of, "loan_year": now // 12 + 1, "month": now + 1,
            "tax_year": max(tax_year(as_of), int(tax_years[0])),
            "balance_cents": int(closing[now]) if ends[0] < as_of else borrowed,
            "annual_rate": sum(p["balance_cents"] * p["annual_rate"] for p in owing) / sum(p["balance_cents"] for p in owing) if owing else float(ledger.annual_rate[now]),
        },
        "loans_today": owing,
        "minimum_warning": _minimum_warning(ledger, _column(parts, "rows", "paying_cents", term), _column(parts, "rows", "chosen_cents", term), now, any(loan["interest_only_months"] > now for loan in loans)),
        "standing": standing(loans, parts, now, ends[0] < as_of, as_of),
        "finish_in": finish_in(loans, parts, ends, now, ends[0] < as_of),
        "stress": _stress(loans, parts, current, min(12, term - now // 12 * 12) / 12, now, ends[0] < as_of, as_of),
        "years": years,
        "months": ledger.as_arrays(),
    }, ledger


def _minimum_warning(ledger: Ledger, paying: np.ndarray, chosen: np.ndarray, now: int, interest_only: bool) -> Optional[dict]:
    """The first repayment in the next year where the lender's minimum passes what is paid today.

    A real month compares with what was really paid. A rate can rise before a repayment that the lender hasn't changed yet.
    An interest-only payment moves with the days in the month and the offset, so it compares with the minimum too.
    """
    today = int(chosen[now] if ledger.actual[now] and chosen[now] else paying[now])
    enough = (today if ledger.actual[now] and not interest_only else max(today, int(ledger.required[now]))) + 100
    for month in range(now + 1, min(now + 13, len(paying))):
        if ledger.required[month] > enough:
            return {"date": ledger.ends[month].isoformat(), "annual_rate": round(float(ledger.annual_rate[month]), 6),
                    "required_cents": int(ledger.required[month]), "paying_cents": today}
    return None


def _month_ends(starts: Sequence[date], settled: date, term: int) -> list[date]:
    """The day each month of ownership ends, counted from settlement."""
    return [*starts[1:], due_dates(settled, term + 1)[-1]]


def _years(ledger: Ledger) -> list[dict]:
    """Loan years, before tax: sums of the ledger's months, with balances at each year's end."""
    def by_year(values: np.ndarray) -> list[int]:
        return list(total_by(ledger.loan_years, values).values())

    rent, interest, principal, lump = (by_year(v) for v in (ledger.rent, ledger.interest, ledger.principal, ledger.lump_sum))
    costs = {name: by_year(values) for name, values in ledger.costs.items()}
    flow = by_year(ledger.cash_flow)
    years, cumulative = [], 0
    for index in range(len(rent)):
        last = min((index + 1) * 12, len(ledger.starts)) - 1
        cumulative += flow[index]
        value, balance = int(ledger.value[last]), int(ledger.closing[last])
        years.append({
            "year": index + 1, "rent_cents": rent[index], "costs": {name: values[index] for name, values in costs.items()},
            "total_costs_cents": sum(values[index] for values in costs.values()),
            "interest_cents": interest[index], "principal_cents": principal[index], "lump_sum_cents": lump[index],
            "cash_flow_cents": flow[index], "cumulative_cash_flow_cents": cumulative,
            "property_value_cents": value, "loan_balance_cents": balance, "equity_cents": value - balance,
        })
    return years


def _stress(loans: list[dict], parts: list[dict], year: dict, part_of_year: float, now: int, started: bool, as_of: date) -> list[dict]:
    """Repayments if rates moved today, on today's balance and the months left. Costs and rent stay as they are."""
    operating_income = round((year["rent_cents"] - year["total_costs_cents"]) / part_of_year)
    out = []
    for rise in (0.0, 0.01, 0.02, 0.03):
        full = interest_only = paid = 0
        weighted = owed = 0.0
        for loan, part in zip(loans, parts, strict=True):
            rows = part["rows"]
            if now >= len(rows):
                continue
            row, gone = rows[now], now + 1 if started else 0
            balance = row["closing_cents"] if started else row["opening_cents"]
            if not balance or gone >= loan["term_months"]:
                continue
            rate = (rate_today(loan, row, as_of) if started else row["annual_rate"]) + rise
            still = loan["interest_only_months"] - gone
            repayment = monthly_payment(balance, rate, loan["term_months"] - max(gone, loan["interest_only_months"]))
            interest = round(balance * rate / 12)
            full += repayment
            interest_only += interest if still > 0 else repayment
            paid += (interest if still > 0 else repayment) + loan["extra_monthly_cents"]
            weighted, owed = weighted + balance * rate, owed + balance
        out.append({
            "annual_rate": weighted / owed if owed else rise,
            "monthly_payment_cents": full,
            "interest_only_payment_cents": interest_only if interest_only != full else None,
            "annual_cash_flow_cents": operating_income - paid * 12,
        })
    return out
