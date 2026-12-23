# @featuretrace:property-analysis — holding costs by dwelling and state, and the yearly projection
# Layer: domain
# Data flow: POST /api/property/analyse -> analyse() -> amortise(), land_tax_cents()
# Related: backend/app/routes/property.py, backend/app/calculations/loan.py, backend/tests/test_engine.py
"""Holding costs by dwelling type and state, and the year-by-year investment projection.

All money is integer cents. The dwelling defaults are indicative starting points that the user
overrides with their own notices; the land tax scales are the published ones (see LAND_TAX).
"""
from datetime import date
from typing import Optional

from app.calculations.loan import amortise, monthly_payment, rate_including_fees, summarise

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
# UPDATE YEARLY. Excludes trust, company, foreign-owner and Perth metropolitan region surcharges.
LAND_TAX = {
    "ACT": {
        "label": "Australian Capital Territory", "period": "from 1 July 2026",
        "source": "https://www.revenue.act.gov.au/rates-and-property-charges/land-tax/how-land-tax-is-calculated",
        # Base amounts are the variable charge plus the $1,778 fixed charge.
        "bands": [(0, 1778, 0.0054), (150_000, 2588, 0.0064), (275_000, 3388, 0.0124),
                  (1_000_000, 12_378, 0.0125), (2_000_000, 24_878, 0.0126)],
    },
    "NSW": {
        "label": "New South Wales", "period": "2027 land tax year",
        "source": "https://www.revenue.nsw.gov.au/taxes-duties-levies-royalties/land-tax/understanding-land-tax/thresholds-and-rates",
        "bands": [(1_075_000, 100, 0.016), (6_571_000, 88_036, 0.02)],
    },
    "NT": {"label": "Northern Territory", "period": "no land tax", "source": None, "bands": []},
    "QLD": {
        "label": "Queensland", "period": "current published scale",
        "source": "https://qro.qld.gov.au/land-tax/calculate/individual/",
        "bands": [(599_999, 500, 0.01), (1_000_000, 4500, 0.0165), (3_000_000, 37_500, 0.0125),
                  (5_000_000, 62_500, 0.0175), (10_000_000, 150_000, 0.0225)],
    },
    "SA": {
        "label": "South Australia", "period": "2026-27",
        "source": "https://www.revenuesa.sa.gov.au/landtax/rates-and-thresholds",
        "bands": [(936_000, 0, 0.005), (1_504_000, 2840, 0.01), (2_188_000, 9680, 0.02), (3_504_000, 36_000, 0.024)],
    },
    "TAS": {
        "label": "Tasmania", "period": "from 1 July 2025",
        "source": "https://www.sro.tas.gov.au/land-tax/rates-of-land-tax",
        "bands": [(124_999, 50, 0.0045), (500_000, 1737.5, 0.015)],
    },
    "VIC": {
        "label": "Victoria", "period": "2027 land tax year",
        "source": "https://www.sro.vic.gov.au/land-tax-current-rates",
        "bands": [(49_999, 500, 0), (100_000, 975, 0), (300_000, 1350, 0.003), (600_000, 2250, 0.006),
                  (1_000_000, 4650, 0.009), (1_800_000, 11_850, 0.0165), (3_000_000, 31_650, 0.0265)],
    },
    "WA": {
        "label": "Western Australia", "period": "current published scale",
        "source": "https://www.wa.gov.au/organisation/department-of-treasury-and-finance/land-tax-assessment",
        "bands": [(300_000, 300, 0), (420_000, 300, 0.0025), (1_000_000, 1750, 0.009), (1_800_000, 8950, 0.018),
                  (5_000_000, 66_550, 0.02), (11_000_000, 186_550, 0.0267)],
    },
}


def land_tax_cents(state: str, land_value_cents: int) -> int:
    """Annual land tax if this is the owner's only taxable land in the state."""
    tax = 0.0
    for above, base, rate in LAND_TAX[state]["bands"]:
        if land_value_cents <= above * 100:
            break
        tax = base * 100 + (land_value_cents - above * 100) * rate
    return round(tax)


def analyse(
    *,
    state: str,
    price_cents: int,
    land_value_cents: int,
    growth_rate: float,
    loan_cents: int,
    annual_rate: float,
    term_months: int,
    start: date,
    loan_fees_cents: int,
    bank_fee_monthly_cents: int,
    extra_monthly_cents: int,
    rate_changes: list[dict],
    weekly_rent_cents: int,
    vacancy_weeks: float,
    management_rate: float,
    rent_growth_rate: float,
    annual_costs: dict[str, int],
    land_tax_applies: bool,
    land_tax_override_cents: Optional[int],
    cost_growth_rate: float,
) -> dict:
    """Project the loan, holding costs, cash flow and equity for every year of the loan term.

    Money in and out is integer cents. Income and costs continue after extras clear the loan, and a
    part year at the end is charged pro rata. Figures are before income tax: after_tax() adds it.
    """
    plain = amortise(loan_cents, annual_rate, term_months, start)
    scheduled = amortise(loan_cents, annual_rate, term_months, start, rate_changes)
    rows = amortise(loan_cents, annual_rate, term_months, start, rate_changes, extra_monthly_cents)

    years = []
    cumulative = 0
    for index in range(-(-term_months // 12)):
        months = rows[index * 12:(index + 1) * 12]
        # Income and costs run for the whole term, even if extras clear the loan early.
        part = min(12, term_months - index * 12) / 12
        inflation = (1 + cost_growth_rate) ** index
        growth = (1 + growth_rate) ** index

        rent = round(weekly_rent_cents * (WEEKS_PER_YEAR - vacancy_weeks) * (1 + rent_growth_rate) ** index * part)
        costs = {name: round(cents * inflation * part) for name, cents in annual_costs.items()}
        costs["management_cents"] = round(rent * management_rate)
        if not land_tax_applies:
            tax = 0
        elif land_tax_override_cents is not None:
            tax = land_tax_override_cents * inflation
        else:
            # ponytail: today's thresholds are held while land grows; index them if the states start to.
            tax = land_tax_cents(state, round(land_value_cents * growth))
        costs["land_tax_cents"] = round(tax * part)
        costs["bank_fees_cents"] = bank_fee_monthly_cents * len(months)

        interest = sum(m["interest_cents"] for m in months)
        principal = sum(m["principal_cents"] for m in months)
        total_costs = sum(costs.values())
        cash_flow = rent - total_costs - interest - principal
        cumulative += cash_flow
        value = round(price_cents * (1 + growth_rate) ** (index + part))
        balance = months[-1]["closing_cents"] if months else 0
        years.append({
            "year": index + 1,
            "rent_cents": rent,
            "costs": costs,
            "total_costs_cents": total_costs,
            "interest_cents": interest,
            "principal_cents": principal,
            "cash_flow_cents": cash_flow,
            "cumulative_cash_flow_cents": cumulative,
            "property_value_cents": value,
            "loan_balance_cents": balance,
            "equity_cents": value - balance,
        })

    first = years[0]
    operating_income = first["rent_cents"] - first["total_costs_cents"]
    first_year_part = min(12, term_months) / 12
    bank_fees = first["costs"]["bank_fees_cents"]  # a cost of the loan, so it isn't part of the net yield
    # Repayment if rates moved today; costs and rent stay as they are.
    stress = []
    for rise in (0.0, 0.01, 0.02, 0.03):
        payment = monthly_payment(loan_cents, annual_rate + rise, term_months)
        stress.append({
            "annual_rate": annual_rate + rise,
            "monthly_payment_cents": payment,
            "annual_cash_flow_cents": round(operating_income / first_year_part) - (payment + extra_monthly_cents) * 12,
        })

    return {
        "loan": {
            "without_changes": summarise(plain),
            "scheduled": summarise(scheduled),
            "actual": summarise(rows),
            "rate_including_fees": rate_including_fees(loan_cents, annual_rate, term_months, loan_fees_cents),
            "lvr": loan_cents / price_cents,
        },
        "yields": {
            "gross": weekly_rent_cents * WEEKS_PER_YEAR / price_cents,
            "net": (operating_income + bank_fees) / first_year_part / price_cents,
        },
        "break_even_year": next((y["year"] for y in years if y["cash_flow_cents"] >= 0), None),
        "stress": stress,
        "years": years,
        "schedule": rows,
    }
