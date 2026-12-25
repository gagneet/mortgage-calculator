# @featuretrace:property-analysis — the monthly ledger, dates, costs, values, owners and depreciation reports
# Layer: test
# Data flow: test cases -> analyse_property(), value_path(), spread()
# Related: backend/app/calculations/ledger.py, backend/app/calculations/value.py, backend/app/calculations/returns.py
"""Ledger and input checks. Run from backend/: python -m tests.test_ledger"""
import gzip
import json
from datetime import date

import numpy as np
from pydantic import ValidationError

from app.calculations.ledger import spread, spread_by
from app.calculations.loan import monthly_payment
from app.calculations.property import land_tax_cents
from app.calculations.reference import rules
from app.calculations.tax import gain_tax
from app.calculations.value import value_path
from app.models.property import AnalysisRequest
from app.routes.property import analyse_property

BASE = {
    "property": {"dwelling": "apartment", "state": "ACT", "price_cents": 60_000_000},
    "loan": {"amount_cents": 48_000_000, "annual_rate": 0.06, "term_months": 360, "start_date": "2024-07-04",
             "fees_cents": 60_000, "bank_fee_monthly_cents": 1000},
    "income": {"weekly_rent_cents": 55_000},
    "purchase": {"settlement_date": "2024-06-04"},
    "tax": {"other_income_cents": 12_000_000},
    "as_of": "2024-06-04",
}


def run(**changes) -> dict:
    """Analyse BASE with some sections changed, and check that every report agrees."""
    body = BASE | {k: BASE.get(k, {}) | v if isinstance(v, dict) else v for k, v in changes.items()}
    if "loans" in body:
        body = {k: v for k, v in body.items() if k != "loan"}
    result = analyse_property(AnalysisRequest(**body))
    months, taxed = result["months"], result["tax_years"]
    for name in ("rent_cents", "interest_cents", "principal_cents", "lump_sum_cents"):
        assert sum(months[name]) == sum(y[name] for y in result["years"]) == sum(y[name] for y in taxed), name
    for name, values in months["costs"].items():
        assert sum(values) == sum(y["costs"][name] for y in result["years"]) == sum(y["costs"][name] for y in taxed), name
    owed = result["loan"]["borrowed_cents"]
    closing = dict(zip(months["date"], months["closing_cents"], strict=True))
    for y in taxed:
        before = [day for day in closing if day <= y["date"]]
        assert y["loan_balance_cents"] <= (closing[before[-1]] if before else owed)  # less when something was paid later in June
        assert y["total_costs_cents"] == sum(y["costs"].values())
        assert abs(y["after_tax_cents"] - (y["rent_cents"] - y["total_costs_cents"] - y["interest_cents"] - y["principal_cents"]
                                           - y["lump_sum_cents"] - y["tax_cents"])) <= 1
        assert abs(sum(o["tax_cents"] for o in y["owners"]) - y["tax_cents"]) <= 2
    return result


def refused(**changes) -> str:
    """The message when a request is refused."""
    try:
        run(**changes)
    except ValidationError as error:
        return str(error)
    raise AssertionError(f"accepted {changes}")


def check_months():
    """Whole cents survive every split, and the months stay small to send."""
    assert spread(1000, 3).tolist() == [333, 334, 333] and spread_by(100, np.array([1, 0, 2])).tolist() == [33, 0, 67]
    assert spread_by(10, np.zeros(4)).sum() == 10
    months = run()["months"]
    assert len(months["date"]) == 360 and months["date"][0] == "2024-07-04" and months["start"][0] == "2024-06-04"
    assert len(gzip.compress(json.dumps(months).encode())) < 25_000


def check_dates():
    """Ownership starts at settlement, not at the first repayment."""
    rows = run()["tax_years"]
    assert (rows[0]["tax_year"], rows[0]["months"], rows[1]["months"]) == (2024, 1, 12)
    assert rows[0]["deductions"]["stamp_duty_cents"] > 0 == rows[1]["deductions"]["stamp_duty_cents"]
    # Daily interest is deducted in the year it accrued: 27 of the 30 days to 4 July are in June.
    daily = run(loan={"interest_basis": "daily"})["tax_years"][0]
    assert abs(daily["deductions"]["interest_cents"] - daily["interest_cents"] * 27 / 30) <= 1
    # No rent and no deductions before it can be rented, but the costs are still paid.
    waits = run(purchase={"first_rented_date": "2024-08-04"}, tax={"construction_cost_cents": 40_000_000})
    assert waits["months"]["rent_cents"][:3] == [0, 0, waits["months"]["rent_cents"][2]] and waits["months"]["rent_cents"][2] > 0
    first = waits["tax_years"][0]
    assert first["deductions"]["interest_cents"] == first["deductions"]["building_cents"] == 0 < first["interest_cents"]
    assert "on or before settlement" in refused(purchase={"contract_date": "2024-06-05"})
    assert "before the first repayment" in refused(purchase={"settlement_date": "2024-07-05"})
    # A repayment belongs to the month of ownership it ends, so it can't come two months or more after settlement.
    assert "less than two months after settlement" in refused(purchase={"settlement_date": "2024-05-04"})
    assert run(purchase={"settlement_date": "2024-05-05"})["tax_years"][0]["months"] == 2
    assert "rented before settlement" in refused(purchase={"first_rented_date": "2024-06-03"})


def check_june():
    """Balances are the ones on 30 June, and a sale that day leaves out July's repayment."""
    plain = {"amount_cents": 50_000_000, "bank_fee_monthly_cents": 0, "fees_cents": 0}
    result = run(loan=plain)
    rows, months = result["tax_years"], result["months"]
    assert [r["loan_balance_cents"] for r in rows[:2]] == [50_000_000, 49_385_985] and months["closing_cents"][12] == 49_333_139
    assert [r["date"] for r in (rows[1], rows[-1])] == ["2025-06-30", "2054-06-04"] and rows[-1]["loan_balance_cents"] == 0
    sale = rows[1]["sale"]
    # 26 days of interest since 4 June, and the repayment of 4 July is taken back out.
    assert sale["loan_repaid_cents"] == round(49_385_985 * (1 + 0.06 * 26 / 365)) and sale["not_paid_cents"] == 299_776
    # A payment on 20 June is in the June balance, as on the bank's statement.
    paid = run(loan=plain | {"lump_sums": [{"date": "2025-06-20", "amount_cents": 1_000_000}]})["tax_years"][1]
    assert paid["loan_balance_cents"] == 48_385_985 and paid["sale"]["not_paid_cents"] == 299_776
    later = run(loan=plain | {"lump_sums": [{"date": "2025-07-02", "amount_cents": 1_000_000}]})["tax_years"][1]
    assert later["loan_balance_cents"] == 49_385_985 and later["sale"]["not_paid_cents"] == 1_299_776


def check_interest_method():
    """Interest counts when it is charged or as it builds up, and all of it counts once."""
    daily = {"interest_basis": "daily"}
    results = {method: run(loan=daily, tax={"interest_method": method}) for method in ("charged", "accrued")}
    totals = [sum(y["deductions"]["interest_cents"] for y in r["tax_years"]) for r in results.values()]
    assert totals[0] == totals[1] == sum(results["charged"]["months"]["interest_cents"])
    assert results["charged"]["tax_years"][0]["deductions"]["interest_cents"] == 0  # the first charge is on 4 July
    assert run(loan=daily)["tax_years"] == results["accrued"]["tax_years"]


def check_today():
    """Figures for today use the rate, balance and months left today."""
    changes = {"rate_changes": [{"month": 13, "rate": 0.05}]}
    now = run(loan=changes, as_of="2026-08-01")
    assert now["as_of"]["loan_year"] == 3 and now["as_of"]["tax_year"] == 2027 and now["as_of"]["started"]
    row = 24
    assert now["as_of"]["balance_cents"] == now["months"]["closing_cents"][row] and now["stress"][0]["annual_rate"] == 0.05
    assert abs(now["stress"][0]["monthly_payment_cents"] - now["months"]["required_cents"][row]) <= 1
    # A lender starts from what is really owed, so rates that don't move leave the minimum where it is.
    ahead = run(loan=changes | {"lump_sums": [{"month": 6, "amount_cents": 1_000_000}]}, as_of="2025-07-20")
    assert ahead["as_of"]["month"] == 13 and abs(ahead["stress"][0]["monthly_payment_cents"] - ahead["months"]["required_cents"][12]) <= 1
    assert run(loan=changes)["as_of"]["loan_year"] == 1
    both = run(loan={"interest_only_months": 60})["stress"][0]
    assert both["interest_only_payment_cents"] == 240_000 < both["monthly_payment_cents"]


def check_land_tax():
    """An ACT unit's variable charge comes from the whole block."""
    assert land_tax_cents("ACT", 500_000_000, 0.01) == 238_700 and land_tax_cents("ACT", 5_000_000) == 204_800
    assert land_tax_cents("ACT", 0) == 0 < 177_800 < land_tax_cents("ACT", 100_000)  # no land, so no fixed charge either
    unit = {"block_value_cents": 500_000_000, "unit_entitlement": 0.01}
    assert run(property=unit, as_of="2026-12-01")["land_tax_estimate_cents"] == 238_700
    level = run(property=unit | {"growth_rate": 0}, as_of="2028-08-01")["tax_years"]
    assert [y["costs"]["land_tax_cents"] for y in level[1:4]] == [222_100, 230_200, 238_700]
    assert abs(level[4]["costs"]["land_tax_cents"] - (177_800 * 1.03 + 60_900)) <= 1
    paid = run(property=unit | {"growth_rate": 0}, land_tax={"actuals": {2025: 200_000}}, as_of="2028-08-01")["tax_years"]
    assert paid[1]["costs"]["land_tax_cents"] == 200_000 and abs(paid[2]["costs"]["land_tax_cents"] - 230_200 * 200_000 / 222_100) <= 6
    assert "both the block value" in refused(property={"block_value_cents": 1})
    assert "only for ACT units" in refused(property=unit | {"state": "NSW"})
    assert "only for ACT units" in refused(property=unit | {"dwelling": "house"})


def check_costs():
    """Bills fall in their month, and a real amount replaces a plan and carries forward."""
    lines = [
        {"id": "strata", "label": "Strata", "amount_cents": 400_000, "times_a_year": 4, "due_month": 8},
        {"id": "pest", "label": "Pest", "amount_cents": 30_000, "times_a_year": 1, "due_month": 3, "growth_rate": 0, "actuals": {2027: 50_000}},
        {"id": "pool", "label": "Pool", "amount_cents": 120_000, "grows_from_year": 5},
    ]
    result = run(cost_lines=lines, income={"paid": "fortnightly", "vacancy_weeks": 0, "growth_rate": 0, "letting_fee_weeks": 1, "new_tenant_every_years": 2}, as_of="2027-08-01")
    months = result["months"]
    paid = [start[5:7] for start, cents in zip(months["start"], months["costs"]["strata_cents"]) if cents]
    assert set(paid) == {"08", "11", "02", "05"} and result["years"][0]["costs"]["strata_cents"] == 400_000
    by_year = {y["tax_year"]: y["costs"] for y in result["tax_years"]}
    assert [by_year[y]["pest_cents"] for y in (2026, 2027, 2028)] == [30_000, 50_000, 50_000]
    assert [y["costs"]["pool_cents"] for y in result["years"][:5]] == [120_000] * 4 + [123_600]
    assert set(months["rent_cents"]) == {220_000, 330_000} or set(months["rent_cents"]) == {110_000 * 2, 110_000 * 3}
    letting = [cents for cents in months["costs"]["letting_cents"][:36] if cents]
    assert letting == [55_000, 55_000]
    real = run(income={"actuals": {2025: 2_000_000}, "other_rents": [{"label": "Room", "weekly_cents": 10_000}]})
    assert real["tax_years"][1]["rent_cents"] == 2_000_000 + run(income={"weekly_rent_cents": 10_000})["tax_years"][1]["rent_cents"]
    assert "its own name" in refused(cost_lines=[lines[0], lines[0]]) and "its own name" in refused(cost_lines=[lines[0] | {"id": "management"}])


def check_actuals():
    """A real amount changes later years only when it says something about them."""
    rent = {"weekly_rent_cents": 50_000, "vacancy_weeks": 0, "growth_rate": 0}
    later = "2028-08-01"
    got = [y["rent_cents"] for y in run(income=rent | {"actuals": {2025: 0}}, as_of=later)["tax_years"][:4]]
    assert got == [216_667, 0, 2_600_000, 2_600_000], got

    def water(as_of: str = later, **more) -> list[int]:
        line = {"id": "water", "label": "Water", "amount_cents": 120_000, "growth_rate": 0, "actuals": {2025: 300_000}} | more
        return [y["costs"]["water_cents"] for y in run(cost_lines=[line], as_of=as_of)["tax_years"][:4]]

    assert water() == [10_000, 300_000, 300_000, 300_000]  # the default, as before
    assert water(forecast="planned") == [10_000, 300_000, 120_000, 120_000]
    assert water(actuals={2024: 90_000}) == [90_000, 120_000, 120_000, 120_000]  # one month of ownership
    assert water(as_of="2025-05-01") == [10_000, 300_000, 120_000, 120_000]  # not over yet
    assert water(as_of="2025-05-01", forecast="actual_unfinished") == [10_000, 300_000, 300_000, 300_000]


def check_bills():
    """Bills land in the month they are due, a line can change or stop, and one-offs stay out of the forecast."""
    regular = [{"date": "2025-07-16", "amount_cents": 160_000}, {"date": "2025-10-20", "amount_cents": 40_000}, {"date": "2026-01-31", "amount_cents": 40_000}]
    base = {"id": "strata", "label": "Strata", "amount_cents": 120_000, "times_a_year": 4, "due_month": 8, "growth_rate": 0}

    def strata(as_of: str = "2028-08-01", **more) -> tuple[list[int], dict]:
        result = run(cost_lines=[base | more], as_of=as_of)
        return [y["costs"]["strata_cents"] for y in result["tax_years"][1:5]], result["months"]

    years, months = strata(bills=regular)
    assert years == [120_000, 240_000, 240_000, 240_000]
    assert {day[:7]: c for day, c, y in zip(months["start"], months["costs"]["strata_cents"], months["tax_year"]) if c and y == 2026} == {
        "2025-07": 160_000, "2025-10": 40_000, "2026-01": 40_000}
    assert strata(bills=[regular[0] | {"one_off": True}])[0] == [120_000, 280_000, 120_000, 120_000]
    # October's bill is the plan's November one, a few days early. February's and May's are still to come.
    assert strata("2025-10-25", bills=regular[:2])[0] == [120_000, 260_000, 120_000, 120_000]
    assert strata("2025-08-25", bills=regular[:2])[0] == [120_000, 260_000, 120_000, 120_000]  # the same before it's due
    assert strata(changes=[{"date": "2026-07-01", "amount_cents": 200_000, "times_a_year": 2}])[0] == [120_000, 120_000, 200_000, 200_000]
    # A new amount isn't scaled by the bills before it.
    assert strata(bills=regular, changes=[{"date": "2027-07-01", "amount_cents": 200_000, "times_a_year": 2}])[0] == [120_000, 240_000, 240_000, 200_000]
    assert strata(end_date="2026-06-30")[0] == [120_000, 120_000, 0, 0]
    # A bill due on 2 July is in the new tax year, though the month of ownership began in June.
    assert strata(bills=[regular[0] | {"date": "2025-07-02"}])[0][:2] == [120_000, 160_000]
    assert "both bills and a yearly amount for 2025-26" in refused(cost_lines=[base | {"bills": regular, "actuals": {2026: 1}}])
    assert "before settlement" in refused(cost_lines=[base | {"bills": [regular[0] | {"date": "2024-06-01"}]}])


def check_rent():
    """Rent follows its payment dates and its dated changes."""
    income = {"weekly_rent_cents": 50_000, "paid": "fortnightly", "vacancy_weeks": 2, "growth_rate": 0.1, "management_rate": 0.1,
              "first_payment_date": "2025-07-02", "rent_changes": [{"date": "2025-09-10", "weekly_cents": 50_400}]}
    bought = {"purchase": {"settlement_date": "2025-06-04", "first_rented_date": "2025-06-28"}, "loan": {"start_date": "2025-07-04"}, "as_of": "2025-06-04"}
    years = run(income=income, **bought)["tax_years"]
    assert [y["rent_cents"] for y in years[:2]] == [0, 2_616_800]
    assert years[1]["costs"]["management_cents"] == 261_680
    # A day earlier, the 27th payment lands on 30 June 2026.
    early = income | {"first_payment_date": "2025-07-01", "rent_changes": [{"date": "2025-09-09", "weekly_cents": 50_400}]}
    assert run(income=early, **bought)["tax_years"][1]["rent_cents"] == 2_616_800 + 100_800
    # Growth waits for the anniversary, and empty weeks are for later years only.
    assert years[2]["rent_cents"] == 6 * round(50_400 * 2 * 50 / 52) + 21 * round(55_440 * 2 * 50 / 52)
    assert "same date" in refused(income={"rent_changes": income["rent_changes"] * 2})
    monthly = run(income={"weekly_rent_cents": 52_000, "vacancy_weeks": 0, "growth_rate": 0, "first_payment_date": "2024-07-01"})["tax_years"]
    assert [y["rent_cents"] for y in monthly[:2]] == [0, 12 * round(52_000 * 52 / 12)]


def check_agents():
    """The fee follows each agent's rate and can be replaced by what was paid."""
    bought = {"purchase": {"settlement_date": "2025-07-01"}, "loan": {"start_date": "2025-08-01"}, "as_of": "2028-08-01"}
    income = {"weekly_rent_cents": 100_000 * 12 // 52, "paid": "monthly", "vacancy_weeks": 0, "growth_rate": 0, "management_rate": 0.078,
              "management_changes": [{"date": "2026-04-01", "rate": 0.077}], "actuals": {2026: 1_200_000}}

    def fees(**more) -> list[int]:
        return [y["costs"]["management_cents"] for y in run(income=income | more, **bought)["tax_years"][:4]]

    assert fees()[:2] == [93_300, 92_400]  # 9 x $78 + 3 x $77
    assert fees(management_actuals={2026: 93_000})[0] == 93_000
    # A rate that starts later isn't scaled by what the last agent charged.
    assert fees(management_actuals={2026: 50_000}, management_changes=[{"date": "2027-07-01", "rate": 0.077}])[2] == 92_400
    assert "same date" in refused(income={"management_changes": income["management_changes"] * 2})
    # A new tenant every two years, and a renewal in between.
    letting = run(income={"weekly_rent_cents": 50_000, "growth_rate": 0, "letting_fee_weeks": 2, "renewal_fee_weeks": 0.5, "new_tenant_every_years": 2})
    assert [y["costs"]["letting_cents"] for y in letting["years"][:4]] == [100_000, 25_000, 100_000, 25_000]


def check_owner_reports():
    """Each owner claims what their own report says, and the property claims the sum."""
    def line(cents: int) -> list[dict]:
        return [{"tax_year": 2025, "diminishing_cents": cents, "prime_cents": cents}]

    share = [{"share": 0.99, "other_income_cents": 12_000_000}, {"share": 0.01, "other_income_cents": 12_000_000}]
    own = run(tax={"owners": [share[0] | {"schedule": line(370_000)}, share[1] | {"schedule": line(38_000)}]})["tax_years"][1]
    split = run(tax={"owners": share, "schedule": line(408_000)})["tax_years"][1]
    assert own["deductions"] == split["deductions"] and own["deductions"]["building_cents"] == 408_000
    assert [o["depreciation_cents"] for o in own["owners"]] == [370_000, 38_000]
    # Both earn $120,000, so each dollar moved between them is taxed at 32%: 30% and the Medicare levy.
    moved = 38_000 - 4_080
    assert [round(a["tax_cents"] - b["tax_cents"]) for a, b in zip(own["owners"], split["owners"], strict=True)] == [round(moved * 0.32), -round(moved * 0.32)]
    # An owner with no report keeps their share of the whole property's.
    partly = run(tax={"owners": [share[0] | {"schedule": line(370_000)}, share[1]], "schedule": line(400_000)})["tax_years"][1]
    assert partly["deductions"]["building_cents"] == 374_000
    assert "same year twice" in refused(tax={"owners": [share[0] | {"schedule": line(1) * 2}, share[1]]})


def check_warning():
    """The page can say when the lender's minimum will pass what is paid today."""
    loan = {"amount_cents": 50_000_000, "repayment_mode": "hold", "repayment_cents": 320_000, "lump_sums": [{"month": 6, "amount_cents": 1_000_000}],
            "rate_changes": [{"month": 13, "rate": 0.065}, {"month": 25, "rate": 0.075}]}
    assert run(loan=loan, as_of="2026-01-10")["minimum_warning"] == {
        "date": "2026-07-04", "annual_rate": 0.075, "required_cents": 337_696, "paying_cents": 320_000}
    assert run(loan=loan, as_of="2025-01-10")["minimum_warning"] is None  # $3,075 is less than what is paid
    assert run(loan=loan, as_of="2026-08-01")["minimum_warning"] is None  # it has already happened
    # The rate rose before the last repayment, and the lender hasn't changed the direct debit yet.
    rows = [{"date": "2024-07-04", "type": "interest", "amount_cents": 250_000}, {"date": "2024-07-04", "type": "repayment", "amount_cents": 310_000},
            {"date": "2024-07-20", "type": "rate_change", "rate": 0.075},
            {"date": "2024-08-04", "type": "interest", "amount_cents": 280_000}, {"date": "2024-08-04", "type": "repayment", "amount_cents": 310_000}]
    behind = {"amount_cents": 50_000_000, "repayment_mode": "hold", "statement": {"opened": "2024-06-04", "opening_cents": 50_000_000, "rows": rows}}
    warned = run(loan=behind, as_of="2024-08-20")
    assert (warned["minimum_warning"]["date"], warned["minimum_warning"]["paying_cents"]) == ("2024-09-04", 310_000)
    # With the lender's figure it's the month after, because that figure wouldn't clear the loan. What is paid stays put until then.
    told = run(loan=behind | {"minimums": [{"date": "2024-09-04", "amount_cents": 305_000}]}, as_of="2024-08-20")
    assert told["minimum_warning"]["date"] == "2024-10-04" and told["months"]["interest_cents"][2] + told["months"]["principal_cents"][2] == 310_000
    assert told["loan"]["actual"]["highest_payment_cents"] < 355_000  # no large last repayment


def check_finish_in():
    """The payment for a chosen number of years clears the loan then, and matches the annuity formula without changes."""
    loan = {"amount_cents": 50_000_000}
    rows = {r["years"]: r for r in run(loan=loan, as_of="2024-01-01")["finish_in"]}
    assert max(rows) == 29 and len(rows) == 29
    for years, row in rows.items():
        assert abs(row["monthly_cents"] - monthly_payment(50_000_000, 0.06, years * 12)) <= 1, years
    assert abs(rows[10]["interest_cents"] + 50_000_000 - rows[10]["monthly_cents"] * 120) < 200
    # Paying it through the ordinary engine finishes in that month, with a rate change on the way.
    changes = loan | {"rate_changes": [{"month": 13, "rate": 0.07}]}
    pay = next(r for r in run(loan=changes, as_of="2024-01-01")["finish_in"] if r["years"] == 8)
    paid = run(loan=changes | {"repayment_mode": "hold", "repayment_cents": pay["monthly_cents"]}, as_of="2024-01-01")["loan"]
    assert paid["paid_off"] == pay["date"] and abs(paid["actual"]["total_interest_cents"] - pay["interest_cents"]) < 100
    # Part way through, it starts from what is owed today. Nothing is offered once the loan is gone.
    later = run(loan=loan, as_of="2034-06-20")
    assert later["finish_in"][0]["date"] == "2035-06-04"
    assert run(loan=loan, as_of="2060-01-01")["finish_in"] == []
    # The same rate after a chosen payment from a date gives the same finish as the row that asked for it.
    today = run(loan=loan, as_of="2026-01-10")
    ten = today["finish_in"][9]
    chosen = run(loan=loan | {"pay_changes": [{"date": "2026-01-20", "amount_cents": ten["monthly_cents"]}]}, as_of="2026-01-10")
    assert chosen["loan"]["paid_off"] == ten["date"] and chosen["months"]["closing_cents"][18] == today["months"]["closing_cents"][18]
    halves = run(loans=[BASE["loan"] | {"amount_cents": 25_000_000}] * 2, as_of="2024-01-01")["finish_in"]
    assert abs(halves[9]["monthly_cents"] - rows[10]["monthly_cents"]) <= 1


def check_standing():
    """The facts today: what this payment does at this rate, and what extras already did."""
    loan = {"amount_cents": 50_000_000}
    assert run(loan=loan, as_of="2024-06-10")["standing"] is None
    plain = run(loan=loan, as_of="2026-07-10")["standing"]
    assert plain["ahead_cents"] == 0 and plain["owed_at_end_cents"] < 1000 and plain["months_left"] == 335 and plain["needed_cents"] == 299_776
    extra = run(loan=loan | {"lump_sums": [{"month": 6, "amount_cents": 1_000_000}]}, as_of="2026-07-10")["standing"]
    assert extra["ahead_cents"] > 1_000_000 and extra["needed_cents"] < plain["needed_cents"] == extra["needed_without_cents"]
    assert extra["months_sooner"] > 12 and extra["interest_saved_cents"] > 3_000_000


def check_regular_payment():
    """What is regularly paid isn't confused by an extra, a fortnightly loan, an offset or an interest-only period."""
    def tracked(paid: list, **loan) -> dict:
        rows = [{"date": f"2024-0{m}-04", "type": "interest", "amount_cents": 250_000} for m in (7, 8, 9)]
        rows += [{"date": f"2024-0{m}-{day:02}", "type": "repayment", "amount_cents": cents} for m in (7, 8, 9) for day, cents in paid]
        return run(loan=loan | {"amount_cents": 50_000_000, "statement": {"opened": "2024-06-04", "opening_cents": 50_000_000, "rows": rows}}, as_of="2024-09-25")
    for paid in ([(4, 300_000), (3, 100_000)], [(4, 300_000), (1, 900_000)], [(2, 300_000)]):  # the last has no payment on the due day
        result = tracked(paid)
        assert result["standing"]["paying_cents"] == 300_000 and result["minimum_warning"] is None, paid
    halves = tracked([(4, 151_000), (18, 151_000)], frequency="fortnightly")
    assert halves["standing"]["paying_cents"] == 327_167 and halves["minimum_warning"] is None  # 26 halves a year
    same = tracked([(4, 138_462), (18, 138_462)], frequency="fortnightly", accelerated=False)
    assert same["standing"]["paying_cents"] == 300_001
    # An offset lowers an interest-only payment. That isn't a minimum about to rise.
    assert run(loan={"interest_only_months": 60, "offset_cents": 10_000_000}, as_of="2026-01-10")["minimum_warning"] is None
    # The date agrees with the full projection when there's an offset, and to a few months for fortnightly payments.
    often = run(loan={"frequency": "fortnightly"}, as_of="2026-07-10")
    assert abs((date.fromisoformat(often["standing"]["finishes"]) - date.fromisoformat(often["loan"]["paid_off"])).days) < 100
    for loan in ({"offset_cents": 10_000_000}, {"offset_cents": 10_000_000, "extra_monthly_cents": 50_000}):
        result = run(loan=loan, as_of="2026-07-10")
        assert result["standing"]["finishes"] == result["loan"]["paid_off"], loan
    # A chosen payment is the whole payment: it replaces the extra, and it is paid during interest-only.
    for loan in ({"extra_monthly_cents": 50_000}, {"interest_only_months": 60}, {"extra_monthly_cents": 50_000, "interest_only_months": 60}):
        ten = run(loan=loan, as_of="2026-01-10")["finish_in"][9]
        chosen = run(loan=loan | {"pay_changes": [{"date": "2026-01-20", "amount_cents": ten["monthly_cents"]}]}, as_of="2026-01-10")
        assert chosen["loan"]["paid_off"] == ten["date"], loan


def check_reality():
    """One ordinary year at today's figures: checked by hand, by state, and with nothing growing."""
    loan = {"amount_cents": 48_000_000, "statement": {"opened": "2026-07-10", "opening_cents": 46_000_000, "rows": []}, "repayment_mode": "hold", "repayment_cents": 300_000}
    owned = {"loan": loan, "as_of": "2026-07-20", "tax": {"tax_rate": 0.32}, "income": {"weekly_rent_cents": 55_000, "rent_changes": [{"date": "2025-09-01", "weekly_cents": 60_000}]}}
    now = run(**owned)["reality"]
    assert (now["weekly_rent_cents"], now["rent_cents"], now["balance_cents"], now["interest_cents"]) == (60_000, 3_120_000, 46_000_000, 2_760_000)
    assert now["repayment_cents"] == 300_000 and now["principal_cents"] == 3_600_000 - 2_760_000
    assert now["total_costs_cents"] == sum(c["cents"] for c in now["costs"]) and now["cash_cents"] == 3_120_000 - now["total_costs_cents"] - 3_600_000
    assert now["taxable_cents"] == 3_120_000 - now["total_costs_cents"] - 2_760_000 and now["tax_cents"] == round(now["taxable_cents"] * 0.32)
    assert now["needed_cents"] == monthly_payment(46_000_000, 0.06, now["months_left"]) and now["tested_rate"] == 0.09
    # The rent that breaks even really does, after the manager's share.
    even = run(**owned | {"income": {"weekly_rent_cents": now["rent_to_break_even_cents"]}})["reality"]
    assert abs(even["cash_cents"]) < 100
    # No growth setting moves any of it.
    grown = run(**owned | {"cost_growth_rate": 0.1, "sale": {"inflation_rate": 0.09}, "income": owned["income"] | {"growth_rate": 0.1}})["reality"]
    assert grown == now
    # The ACT limit is 110% of the index, a year after the last rise, with eight weeks' notice.
    index = rules()["canberra_rents"]["yearly_change"]
    rise = now["rent_rise"]
    assert (rise["since"], rise["allowed_from"], rise["cap_rate"]) == ("2025-09-01", "2026-09-14", round(index * 1.1, 5))  # notice given today
    assert rise["most_cents"] == round(60_000 * rise["cap_rate"])
    later = run(**owned | {"income": {"weekly_rent_cents": 55_000, "rent_changes": [{"date": "2026-06-01", "weekly_cents": 60_000}]}})["reality"]["rent_rise"]
    assert (later["allowed_from"], later["notice_by"]) == ("2027-06-01", "2027-04-06")
    territory = run(**owned | {"property": {"state": "NT"}, "income": {"weekly_rent_cents": 55_000, "rent_changes": [{"date": "2026-06-01", "weekly_cents": 60_000}]}})["reality"]["rent_rise"]
    assert (territory["allowed_from"], territory["cap_rate"]) == ("2026-12-01", None)
    # Someone buying now: an established home's loss waits, and a new one's doesn't.
    buying = {"purchase": {"settlement_date": "2026-12-24", "contract_date": "2026-12-24"}, "loan": {"start_date": "2027-01-24"}, "as_of": "2026-12-24", "tax": {"tax_rate": 0.32}}
    old, new = run(**buying)["reality"], run(**buying | {"purchase": buying["purchase"] | {"new_build": True}})["reality"]
    assert old["losses_wait"] and old["tax_cents"] == 0 and old["rent_rise"]["allowed_from"] is None
    assert not new["losses_wait"] and new["tax_cents"] < 0 and old["cash_cents"] == new["cash_cents"]
    # The latest real amount is used for a cost, and a once-only bill isn't.
    line = {"id": "strata", "label": "Strata", "amount_cents": 100_000, "times_a_year": 4}
    def strata(**more) -> int:
        return next(c["cents"] for c in run(**owned | {"cost_lines": [line | more]})["reality"]["costs"] if c["id"] == "strata")
    assert strata() == 100_000 and strata(actuals={2025: 110_000, 2026: 120_000}) == 120_000
    assert strata(changes=[{"date": "2026-07-01", "amount_cents": 500_000, "times_a_year": 4}, {"date": "2027-07-01", "amount_cents": 900_000}]) == 500_000
    bills = [{"date": day, "amount_cents": 30_000} for day in ("2025-07-01", "2025-10-01", "2026-01-01", "2026-04-01", "2026-07-01")]
    assert strata(bills=[*bills, {"date": "2026-05-01", "amount_cents": 99_000, "one_off": True}]) == 120_000
    assert run(loan={"amount_cents": 0}, as_of="2026-07-20")["reality"]["repayment_cents"] == 0


def check_reality_loans():
    """The loan on the reality check: parts, interest-only, fortnightly payments, a new rate, and the owner's own words."""
    part = BASE["loan"] | {"amount_cents": 25_000_000}
    split = run(loans=[part, part | {"term_months": 120}], as_of="2024-07-10")["reality"]
    assert split["needed_cents"] == split["repayment_cents"] == monthly_payment(25_000_000, 0.06, 360) + monthly_payment(25_000_000, 0.06, 120)
    for day in ("2025-02-20", "2025-03-20"):  # the same in a short month and a long one
        now = run(loan={"interest_only_months": 60, "interest_basis": "daily", "offset_cents": 8_000_000}, as_of=day)["reality"]
        assert now["interest_only"] and now["principal_cents"] == 0 and now["interest_cents"] == 2_400_000 and now["needed_cents"] == monthly_payment(48_000_000, 0.06, 300)
    halves = run(loan={"frequency": "fortnightly"}, as_of="2024-06-10")["reality"]
    assert abs(halves["repayment_cents"] * 12 - monthly_payment(48_000_000, 0.06, 360) * 13) <= 12
    # A change since the last repayment is today's rate everywhere, before the next repayment.
    moved = run(loan={"rate_changes": [{"date": "2026-01-10", "rate": 0.07}]}, as_of="2026-01-20")
    assert moved["reality"]["annual_rate"] == moved["standing"]["annual_rate"] == moved["stress"][0]["annual_rate"] == moved["as_of"]["annual_rate"] == 0.07
    assert moved["reality"]["needed_cents"] > moved["reality"]["repayment_cents"] + 1000
    assert run(loan={"rate_changes": [{"date": "2026-01-25", "rate": 0.07}]}, as_of="2026-01-20")["reality"]["annual_rate"] == 0.06
    said = {"statement": {"opened": "2026-01-20", "opening_cents": 46_000_000, "rows": []}, "repayment_mode": "hold", "repayment_cents": 250_000}
    assert run(loan=said, as_of="2026-01-20")["reality"]["repayment_cents"] == 250_000  # less than the loan needs, but it's what is paid
    # A trial rate dated after the statement's own change in that month is used.
    rows = [{"date": "2026-01-04", "type": "repayment", "amount_cents": 300_000}, {"date": "2026-01-10", "type": "rate_change", "rate": 0.07}]
    tried = run(loan={"statement": {"opened": "2025-12-10", "opening_cents": 46_000_000, "rows": rows}, "rate_changes": [{"date": "2026-01-20", "rate": 0.09}]}, as_of="2026-01-20")
    assert tried["months"]["annual_rate"][19] == 0.09


def check_reality_costs():
    """A part year never stands in for a whole one, the newest real amount wins, and break-even covers the fees that follow the rent."""
    line = {"id": "strata", "label": "Strata", "amount_cents": 480_000, "times_a_year": 4}
    def strata(day: str, **more) -> int:
        return next(c["cents"] for c in run(cost_lines=[line | more], as_of=day)["reality"]["costs"] if c["id"] == "strata")
    assert strata("2025-10-10", actuals={2025: 500_000, 2026: 125_000}) == 500_000  # 2025-26 isn't over
    assert strata("2024-08-10", actuals={2024: 30_000}) == 480_000  # owned for 26 days of it
    bills = [{"date": day, "amount_cents": 130_000} for day in ("2025-07-10", "2025-10-10", "2026-01-10", "2026-04-10", "2026-07-10")]
    assert strata("2026-08-10", actuals={2025: 400_000}, bills=bills) == 520_000
    fees = {"letting_fee_weeks": 2, "new_tenant_every_years": 2, "renewal_fee_weeks": 1}
    now = run(income=fees | {"weekly_rent_cents": 55_000}, as_of="2026-01-10")["reality"]
    assert next(c["cents"] for c in now["costs"] if c["id"] == "letting") == 82_500
    assert abs(run(income=fees | {"weekly_rent_cents": now["rent_to_break_even_cents"]}, as_of="2026-01-10")["reality"]["cash_cents"]) < 100
    # An ordinary year has a whole year's depreciation, even in the months after settlement.
    built = {"purchase": {"settlement_date": "2026-04-24"}, "loan": {"start_date": "2026-05-24"}, "tax": {"construction_cost_cents": 30_000_000}}
    assert run(**built, as_of="2026-06-10")["reality"]["depreciation_cents"] == 750_000


def check_tax_rate():
    """A tax rate can stand in for income, for one owner or for each."""
    tax = {"other_income_cents": 0, "tax_rate": 0.32}
    result = run(tax=tax)
    for y in result["tax_years"][:3]:
        assert abs(y["tax_cents"] - y["taxable_cents"] * 0.32) <= 1
    owners = [{"share": 0.6, "tax_rate": 0.47}, {"share": 0.4, "tax_rate": 0.17}]
    split = run(tax=tax | {"owners": owners})["tax_years"][1]
    assert abs(split["tax_cents"] - split["taxable_cents"] * (0.6 * 0.47 + 0.4 * 0.17)) <= 2
    # An income well inside the top bracket and its 47% agree, on the yearly tax and on the sale.
    rich, rate = run(tax={"other_income_cents": 90_000_000})["tax_years"], run(tax={"tax_rate": 0.47})["tax_years"]
    for a, b in zip(rich[:12], rate[:12], strict=True):
        assert abs(a["tax_cents"] - b["tax_cents"]) <= 1 and abs(a["sale"]["tax_cents"] - b["sale"]["tax_cents"]) <= 5, a["tax_year"]
    # On a low rate, growth after July 2027 is still taxed at 30% or more.
    low = run(tax={"tax_rate": 0.17})["tax_years"][12]["sale"]
    assert low["tax_cents"] > low["taxable_gain_cents"] * 0.17
    # The minimum is income tax, so Medicare is added to it: 32 cents on a 17% rate. A 47% rate is already above it.
    assert [round(gain_tax(0, 0, 100_000, 2030, rate=rate)["tax"]) for rate in (0.17, 0.32, 0.47)] == [32_000, 32_000, 47_000]
    # Without a rate, the same rule: the minimum tops up income tax and Medicare is separate.
    worked = gain_tax(4_000_000, 0, 100_000, 2030)["tax"]
    assert abs(worked - 32_000) <= 1, worked


def check_values():
    """The value passes through each known one, and one function serves every report."""
    value = value_path(50_000_000, date(2026, 7, 1), [{"date": date(2027, 7, 1), "value_cents": 45_000_000}], 0.03, {})
    assert round(value(date(2027, 7, 1))) == 45_000_000 and round(value(date(2028, 7, 1))) == 46_350_000
    varied = value_path(50_000_000, date(2026, 7, 1), [], 0.03, {2028: 0.10})
    assert round(varied(date(2028, 7, 1))) == round(50_000_000 * 1.03 * 1.10)
    result = run(property={"valuations": [{"date": "2025-07-04", "value_cents": 55_000_000}], "growth_range": 0.02})
    for y in result["tax_years"]:
        assert abs(y["sale"]["price_cents"] - y["property_value_cents"]) <= 1
        assert y["value_low_cents"] <= y["property_value_cents"] <= y["value_high_cents"]
    assert "different dates" in refused(property={"valuations": [{"date": "2024-06-04", "value_cents": 1}]})


def check_buying():
    """Cash to buy is the price and every cost, less the rebate and all that is borrowed."""
    extras = {"searches_cents": 30_000, "adjustments_cents": 90_000, "building_work_cents": 4_000_000, "removable_items_cents": 500_000,
              "stamp_duty_cents": 2_000_000, "rebate_cents": 100_000}
    spent = 60_000_000 + 30_000 + 90_000 + 4_000_000 + 500_000 + 2_000_000 - 100_000 + 60_000 + 800_000
    for borrowed in (False, True):
        result = run(purchase=extras, loan={"lmi_cents": 800_000, "lmi_borrowed": borrowed})
        assert result["cash_needed_cents"] == spent - 48_000_000 - 800_000 * borrowed == sum(result["upfront"].values())
        assert result["loan"]["lvr"] == 0.8 and (result["loan"]["lvr_with_fees"] > 0.8) == borrowed
    rows, plain = result["tax_years"], run(purchase={"stamp_duty_cents": 2_000_000}, loan={"lmi_cents": 800_000, "lmi_borrowed": True})["tax_years"]
    assert rows[0]["deductions"]["running_costs_cents"] == plain[0]["deductions"]["running_costs_cents"] + 90_000
    assert rows[1]["deductions"]["building_cents"] == 100_000 and plain[1]["deductions"]["building_cents"] == 0


def check_tax():
    """A surveyor's report replaces the estimates, and each owner is taxed on their share."""
    schedule = [{"tax_year": 2024, "diminishing_cents": 90_000, "prime_cents": 50_000}, {"tax_year": 2025, "diminishing_cents": 700_000, "prime_cents": 600_000, "building_cents": 500_000}]
    rows = run(tax={"schedule": schedule, "construction_cost_cents": 99_000_000})["tax_years"]
    assert (rows[0]["deductions"]["building_cents"], rows[0]["deductions"]["fixtures_cents"]) == (90_000, 0)
    assert (rows[1]["deductions"]["building_cents"], rows[1]["deductions"]["fixtures_cents"]) == (500_000, 200_000)
    assert rows[2]["deductions"]["building_cents"] == rows[2]["deductions"]["fixtures_cents"] == 0
    # Work the surveyor has already counted isn't claimed again, but it was still paid for.
    bought = {"building_work_cents": 2_000_000, "removable_items_cents": 300_000}
    twice = run(tax={"schedule": schedule}, purchase=bought)
    once = run(tax={"schedule": schedule}, purchase=bought | {"building_work_in_report": True, "removable_items_in_report": True})
    assert [r["tax_years"][1]["deductions"]["building_cents"] for r in (twice, once)] == [550_000, 500_000]
    assert once["tax_years"][1]["deductions"]["fixtures_cents"] == 200_000 < twice["tax_years"][1]["deductions"]["fixtures_cents"]
    assert once["cash_needed_cents"] == twice["cash_needed_cents"]
    assert run(purchase=bought | {"building_work_in_report": True})["tax_years"] == run(purchase=bought)["tax_years"]  # no report
    assert run(tax={"schedule": schedule, "diminishing": False})["tax_years"][1]["deductions"]["fixtures_cents"] == 100_000
    assert "same year twice" in refused(tax={"schedule": [schedule[0], schedule[0]]})

    alone = run()
    one = run(tax={"owners": [{"share": 1, "other_income_cents": 12_000_000}]})
    assert one["tax_years"] == alone["tax_years"]
    two = run(tax={"owners": [{"share": 0.5, "other_income_cents": 12_000_000}] * 2})["tax_years"]
    assert two[1]["owners"][0] == two[1]["owners"][1] and abs(sum(o["tax_cents"] for o in two[1]["owners"]) - two[1]["tax_cents"]) <= 1
    uneven = run(tax={"owners": [{"share": 0.5, "other_income_cents": 20_000_000}, {"share": 0.5, "other_income_cents": 0}]})["tax_years"][1]
    assert uneven["owners"][0]["tax_cents"] < uneven["owners"][1]["tax_cents"] <= 0
    assert "add to 100%" in refused(tax={"owners": [{"share": 0.5}]})


def check_loans():
    """Loan parts add up, and offset money is the owner's own."""
    part = BASE["loan"] | {"amount_cents": 40_000_000, "fees_cents": 0}
    split = run(loans=[part, part | {"amount_cents": 10_000_000, "annual_rate": 0.055, "term_months": 300}])
    assert [p["actual"]["required_payment_cents"] for p in split["loans"]][0] == 239_821
    assert run(loans=[part, part | {"amount_cents": 10_000_000, "annual_rate": 0.055}])["loans"][1]["actual"]["required_payment_cents"] == 56_779
    assert split["loan"]["actual"]["total_interest_cents"] == sum(p["actual"]["total_interest_cents"] for p in split["loans"]) == sum(split["months"]["interest_cents"])
    assert abs(split["loan"]["lvr"] - 50 / 60) < 1e-9 and split["loan"]["actual"]["months"] == 360
    assert "same first repayment" in refused(loans=[part, part | {"start_date": "2024-08-04"}])
    one = run(loans=[BASE["loan"]])
    assert one == run()

    saved = run(loan={"offset_cents": 2_000_000, "offset_monthly_cents": 10_000})
    sale = saved["tax_years"][1]["sale"]
    assert saved["loan"]["offset_saves_cents"] > 0 and sale["offset_cents"] == 2_000_000 + 13 * 10_000
    assert saved["cash_needed_cents"] == run()["cash_needed_cents"]
    # The deposits come back, so the gain from an offset is only the interest it saves and the tax on that.
    better = sale["profit_cents"] - run()["tax_years"][1]["sale"]["profit_cents"]
    assert 0 < better < 200_000

    tracked = run(loan={"interest_basis": "daily", "statement": {"opened": "2024-06-04", "opening_cents": 48_000_000, "rows": [
        {"date": "2024-07-04", "type": "interest", "amount_cents": 236_712}, {"date": "2024-07-04", "type": "repayment", "amount_cents": 287_785},
        {"date": "2024-07-20", "type": "extra", "amount_cents": 1_000_000}]}})
    assert tracked["months"]["actual_months"] == 1 and tracked["tax_years"][0]["actual"] and not tracked["tax_years"][1]["actual"]
    assert tracked["months"]["lump_sum_cents"][1] == 1_000_000


if __name__ == "__main__":
    check_months()
    check_dates()
    check_june()
    check_interest_method()
    check_today()
    check_land_tax()
    check_costs()
    check_actuals()
    check_bills()
    check_rent()
    check_agents()
    check_owner_reports()
    check_warning()
    check_finish_in()
    check_standing()
    check_regular_payment()
    check_reality()
    check_reality_loans()
    check_reality_costs()
    check_tax_rate()
    check_values()
    check_buying()
    check_tax()
    check_loans()
    print("ledger checks passed")
