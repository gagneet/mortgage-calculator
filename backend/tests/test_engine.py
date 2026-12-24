# @featuretrace:property-analysis — engine, land tax and API checks
# Layer: test
# Data flow: test cases -> analyse_property(), amortise(), land_tax_cents()
# Related: backend/app/calculations/loan.py, backend/app/calculations/property.py
"""Engine, land tax and API checks. Run from backend/: python -m tests.test_engine"""
import math
from datetime import date

from app.calculations.loan import amortise, rate_including_fees, summarise
from app.calculations.property import land_tax_cents
from app.models.property import AnalysisRequest
from app.routes.property import analyse_property

START = date(2024, 1, 1)


def check_loan():
    """Schedules balance to the cent and agree with the workbook and the closed forms."""
    rows = amortise(46_007_000, 0.0272, 360, START, [{"month": 61, "rate": 0.035}])
    assert all(type(v) is int for r in rows for k, v in r.items() if k.endswith("_cents"))
    assert rows[-1]["closing_cents"] == 0 and len(rows) == 360
    assert sum(r["principal_cents"] for r in rows) == 46_007_000
    assert all(r["payment_cents"] == r["interest_cents"] + r["principal_cents"] for r in rows)
    r = 0.0272 / 12  # annuity formula, independent of numpy-financial
    assert 0 <= rows[0]["payment_cents"] - 46_007_000 * r / (1 - (1 + r) ** -360) < 1
    # PropertyInvestmentCalculator.xlsx, first month: PMT 1870.8925, interest 1042.8253, principal 828.0672.
    assert (rows[0]["payment_cents"], rows[0]["interest_cents"], rows[0]["principal_cents"]) == (187_090, 104_283, 82_807)
    assert rows[59]["payment_cents"] == rows[0]["payment_cents"] < rows[60]["payment_cents"]

    # Order of rate changes must not matter.
    a, b = {"month": 13, "rate": 0.05}, {"month": 61, "rate": 0.04}
    assert amortise(10**7, 0.06, 360, START, [a, b]) == amortise(10**7, 0.06, 360, START, [b, a])

    # $600k at 6% with $500 extra, against the closed form n = -ln(1 - rP/A) / ln(1 + r).
    extra = summarise(amortise(60_000_000, 0.06, 360, START, extra_monthly_cents=50_000))
    n = -math.log(1 - 0.005 * 60_000_000 / extra["first_payment_cents"]) / math.log(1.005)
    assert extra["months"] == math.ceil(n) == 265, (extra, n)
    assert len(amortise(1_200_000, 0, 12, START)) == 12  # interest free
    assert amortise(0, 0.06, 360, START) == []
    assert rate_including_fees(10**7, 0.06, 360, 0) == 0.06
    assert 0.06 < rate_including_fees(10**7, 0.06, 360, 100_000) < 0.0625


def check_land_tax():
    """Every state scale gives the published amount at its band edges."""
    cases = [
        ("NSW", 1_075_000, 0), ("NSW", 1_175_000, 1700), ("NSW", 6_571_000, 88_036),
        ("VIC", 49_999, 0), ("VIC", 50_000, 500), ("VIC", 400_000, 1650), ("VIC", 1_000_000, 4650),
        ("QLD", 599_999, 0), ("QLD", 1_000_000, 4500), ("SA", 936_000, 0), ("SA", 1_504_000, 2840),
        ("WA", 300_000, 0), ("WA", 400_000, 300), ("WA", 1_000_000, 1750),
        ("TAS", 124_999, 0), ("TAS", 500_000, 1737.5), ("NT", 5_000_000, 0),
        ("ACT", 150_000, 2588), ("ACT", 275_000, 3388), ("ACT", 1_000_000, 12_378), ("ACT", 2_000_000, 24_878),
    ]
    for year, fixed in ((2024, 1612), (2025, 1612), (2026, 1693), (2027, 1778)):  # 2023-24 uses the oldest charge there is
        assert land_tax_cents("ACT", 500_000_000, 0.01, year) == (fixed + 609) * 100
    assert land_tax_cents("ACT", 500_000_000, 0.01, 2029, 0.05) == round((1778 * 1.05**2 + 609) * 100)
    for state, land, expected in cases:
        got = land_tax_cents(state, land * 100) / 100
        assert abs(got - expected) <= 0.011, (state, land, got, expected)


def check_analysis():
    """Yearly figures add up, and each dwelling, land tax and term option takes effect."""
    base = {
        "property": {"dwelling": "apartment", "state": "ACT", "price_cents": 57_490_000},
        "loan": {"amount_cents": 46_007_000, "annual_rate": 0.065, "term_months": 360},
        "income": {"weekly_rent_cents": 55_000},
    }
    result = analyse_property(AnalysisRequest(**base))
    assert len(result["years"]) == 30
    for y in result["years"]:
        assert y["cash_flow_cents"] == (
            y["rent_cents"] - sum(y["costs"].values()) - y["interest_cents"] - y["principal_cents"])
    assert result["years"][0]["costs"]["strata_cents"] == 400_000
    # The estimate is for the tax year it is now. The first year of ownership can cross into the next one.
    assert abs(result["months"]["costs"]["land_tax_cents"][0] * 12 - result["land_tax_estimate_cents"]) <= 12 and result["land_tax_estimate_cents"] > 177_800
    # The first stress row is today's rate, so it must agree with year one apart from rounding.
    assert abs(result["stress"][0]["annual_cash_flow_cents"] - result["years"][0]["cash_flow_cents"]) <= 1

    off = analyse_property(AnalysisRequest(**base, land_tax={"applies": False}))
    assert all(y["costs"]["land_tax_cents"] == 0 for y in off["years"])
    house = analyse_property(AnalysisRequest(**{**base, "property": {**base["property"], "dwelling": "house"}}))
    assert house["years"][0]["costs"]["strata_cents"] == 0

    # Rent and costs carry on after extras clear the loan; an 18-month term gives a half second year.
    early = analyse_property(AnalysisRequest(**{**base, "loan": {**base["loan"], "extra_monthly_cents": 300_000}}))
    assert len(early["years"]) == 30 and early["years"][-1]["interest_cents"] == 0 < early["years"][-1]["rent_cents"]
    short = analyse_property(AnalysisRequest(**{**base, "loan": {**base["loan"], "term_months": 18}}))
    assert len(short["years"]) == 2 and short["years"][1]["rent_cents"] < short["years"][0]["rent_cents"] * 0.6


if __name__ == "__main__":
    check_loan()
    check_land_tax()
    check_analysis()
    print("engine checks passed")
