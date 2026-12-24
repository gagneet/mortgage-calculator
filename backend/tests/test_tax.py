# @featuretrace:property-analysis — stamp duty, income tax, capital gains and return checks
# Layer: test
# Data flow: test cases -> stamp_duty_cents(), total_tax(), gain_tax(), analyse_property()
# Related: backend/app/calculations/tax.py, backend/app/calculations/returns.py
"""Tax and return checks. Run from backend/: python -m tests.test_tax

The named people are the worked examples in the government's negative gearing and CGT explainer (see tax.py).
"""
from datetime import date

import numpy as np

from app.calculations.ledger import tax_year
from app.calculations.returns import internal_rates
from app.calculations.tax import gain_tax, income_tax, losses_are_quarantined, real_gain, stamp_duty_cents, total_tax
from app.models.property import AnalysisRequest
from app.routes.property import analyse_property


def near(got: float, expected: float, within: float = 1.0):
    """Compare cents with published dollars."""
    assert abs(got / 100 - expected) <= within, (got / 100, expected)


def check_duty():
    """Duty matches published amounts, and no scale jumps between its bands."""
    cases = [
        ("ACT", 500_000, 11_400), ("ACT", 500_001, 11_404.32), ("ACT", 650_000, 17_880), ("ACT", 2_000_000, 90_800),
        ("NSW", 1_290_000, 52_237), ("NSW", 3_870_000, 194_137), ("VIC", 650_000, 34_070), ("VIC", 1_000_000, 55_000),
        ("QLD", 5000, 0), ("QLD", 1_000_000, 38_025), ("SA", 1_000_000, 48_830), ("WA", 1_000_000, 42_615.5),
        ("TAS", 1_000_000, 40_185), ("NT", 400_000, 16_514.31), ("NT", 1_000_000, 49_500),
    ]
    for state, price, expected in cases:
        near(stamp_duty_cents(state, price * 100), expected, 0.01)
    for state in ("ACT", "NSW", "NT", "QLD", "SA", "TAS", "VIC", "WA"):
        duties = [stamp_duty_cents(state, price * 100) for price in range(1000, 2_900_000, 1000)]
        assert all(-2000 <= b - a <= 20_000 for a, b in zip(duties, duties[1:])), state


def check_income_tax():
    """Tax matches the published totals and the explainer's value of a rental loss."""
    near(income_tax(19_000_000, 2027), 51_370)
    near(income_tax(19_000_000, 2028), 51_102)
    assert income_tax(2_286_600, 2027) < 100 and income_tax(2_300_000, 2027) > 0  # tax free up to $22,866
    near(total_tax(8_000_000, 2028) - total_tax(6_519_000, 2028), 4761)
    near(total_tax(21_000_000, 2028) - total_tax(19_519_000, 2028), 6961)


def check_gains():
    """Capital gains agree with every example in the explainer."""
    michael = real_gain(56_000_000, 50_000_000, 1.025**2)
    near(michael, 34_688)
    near(gain_tax(30_000_000, 0, michael, 2029)["tax"], 16_303)
    middle = 80_000_000 * 2**0.5  # Jane: doubled over ten years, half of them before the change
    jane = gain_tax(30_000_000, middle - 80_000_000, real_gain(160_000_000, middle, 1.025**5), 2033)
    near(jane["taxable_gain"], 485_643)
    near(jane["tax"], 228_252)
    # David, Ben and Kate: $500,000 for ten years on $100,000 of other income, against the old discount.
    for growth, taxable, extra in ((0.05, 174_405, 8075), (0.025, 0, -24_858), (0.075, 390_474, 58_851)):
        sold = 50_000_000 * (1 + growth) ** 10
        new = gain_tax(10_000_000, 0, real_gain(sold, 50_000_000, 1.025**10), 2038)
        old = gain_tax(10_000_000, sold - 50_000_000, 0, 2038)
        near(new["taxable_gain"], taxable)
        near(new["tax"] - old["tax"], extra)
    # Jack: 14% tax is topped up to 30%. The explainer leaves out the Medicare levy, so take it off.
    levy = (total_tax(3_500_000, 2030) - income_tax(3_500_000, 2030)) - (total_tax(2_500_000, 2030) - income_tax(2_500_000, 2030))
    near(gain_tax(2_500_000, 0, 1_000_000, 2030)["tax"] - levy, 3000)
    assert real_gain(100, 100, 1.5) == 0 and real_gain(90, 100, 1.5) == -10
    # Waiting rental losses come off the gain, and a capital loss is never worth a refund.
    near(gain_tax(10_000_000, 0, 15_008_300, 2038, rental_losses=479_900)["taxable_gain"], 145_284)
    assert gain_tax(10_000_000, -500, -500, 2030)["tax"] == 0


BASE = {
    "property": {"dwelling": "apartment", "state": "NSW", "price_cents": 60_000_000},
    "loan": {"amount_cents": 48_000_000, "annual_rate": 0.065, "term_months": 360, "start_date": "2027-01-15",
             "fees_cents": 60_000, "lmi_cents": 0, "bank_fee_monthly_cents": 1000},
    "income": {"weekly_rent_cents": 55_000},
    "purchase": {"legal_cents": 180_000, "furnishings_cents": 500_000},
    "tax": {"other_income_cents": 12_000_000, "construction_cost_cents": 20_000_000, "building_age_years": 10,
            "fixtures_cents": 2_000_000},
}


def run(**changes) -> dict:
    """Analyse BASE with some sections changed."""
    return analyse_property(AnalysisRequest(**{**BASE, **{k: {**BASE.get(k, {}), **v} for k, v in changes.items()}}))


def check_returns():
    """Tax years add up, each rule switches on when it should, and selling reconciles."""
    assert tax_year(date(2027, 6, 30)) == 2027 and tax_year(date(2027, 7, 1)) == 2028
    old_home = run()
    rows = old_home["tax_years"]
    # Settlement defaults to 15 December, a month before the first repayment, so seven months fall in 2026-27.
    assert [r["months"] for r in rows[:2]] == [7, 12] and sum(r["months"] for r in rows) == 360
    # The same money, whether it is grouped by loan year or tax year.
    assert abs(sum(r["before_tax_cents"] for r in rows) - old_home["years"][-1]["cumulative_cash_flow_cents"]) <= 40
    assert old_home["cash_needed_cents"] == sum(old_home["upfront"].values()) == (
        12_000_000 + stamp_duty_cents("NSW", 60_000_000) + 180_000 + 500_000 + 60_000)

    # Established and bought after 12 May 2026: the loss helps in 2026-27, then waits.
    assert rows[0]["tax_cents"] < 0 == rows[1]["tax_cents"] and rows[1]["waiting_losses_cents"] == -rows[1]["taxable_cents"]
    new_home = run(purchase={"new_build": True})["tax_years"]
    kept = run(purchase={"contract_date": "2026-05-12"})["tax_years"]
    assert new_home[1]["tax_cents"] < 0 and kept[1]["tax_cents"] < 0
    assert losses_are_quarantined(2028, date(2026, 5, 13), False) and not losses_are_quarantined(2027, date(2026, 5, 13), False)
    # Fixtures count for a new build only; furniture you buy always counts. Building claims stop at 40 years.
    assert rows[1]["deductions"]["fixtures_cents"] < new_home[1]["deductions"]["fixtures_cents"]
    assert rows[1]["deductions"]["building_cents"] == 500_000
    assert sum(r["deductions"]["building_cents"] for r in rows) == 15_000_000
    assert sum(r["deductions"]["loan_costs_cents"] for r in rows) == 60_000

    for row in rows:
        sale = row["sale"]
        assert abs(sale["in_hand_cents"] - (
            sale["price_cents"] - sale["selling_costs_cents"] - sale["loan_repaid_cents"] - sale["tax_cents"])) <= 3
        assert abs(sale["profit_cents"] - (sale["in_hand_cents"] + row["cumulative_cents"] + sale["not_paid_cents"] - old_home["cash_needed_cents"])) <= 3
        assert (sale["annual_return"] is None) or (sale["annual_return"] > 0) == (sale["profit_cents"] > 0)
    # ACT duty is claimed in the first year; elsewhere it is not.
    act = run(property={"state": "ACT"})
    assert act["tax_years"][0]["deductions"]["stamp_duty_cents"] == act["upfront"]["stamp_duty_cents"] > 0
    assert rows[0]["deductions"]["stamp_duty_cents"] == 0

    # With no loan, rent, costs, growth or tax, savings at 0% break even and the return is nil.
    idle = run(property={"growth_rate": 0}, loan={"amount_cents": 0, "fees_cents": 0}, income={"weekly_rent_cents": 0},
               annual_costs=dict.fromkeys(("strata_cents", "council_rates_cents", "water_sewerage_cents", "insurance_cents", "maintenance_cents"), 0),
               land_tax={"applies": False}, purchase={"stamp_duty_cents": 0, "legal_cents": 0, "furnishings_cents": 0},
               tax={"construction_cost_cents": 0}, sale={"selling_rate": 0, "savings_rate": 0})["tax_years"][-1]["sale"]
    assert idle["profit_cents"] == idle["ahead_of_savings_cents"] == 0 and abs(idle["annual_return"]) < 1e-9
    assert abs(internal_rates(np.array([[-100.0, 0, 121]]), np.array([0.0, 1, 2]))[0] - 0.1) < 1e-9
    assert run(loan={"amount_cents": 90_000_000})["tax_years"][0]["sale"]["annual_return"] is None
    assert len(run(loan={"term_months": 1})["tax_years"]) == 1


if __name__ == "__main__":
    check_duty()
    check_income_tax()
    check_gains()
    check_returns()
    print("tax checks passed")
