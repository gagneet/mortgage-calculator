# @featuretrace:property-analysis — loan comparison, Excel export and reference data checks
# Layer: test
# Data flow: test cases -> compare_loans(), export_workbook(), options()
# Related: backend/app/calculations/refinance.py, backend/app/calculations/export.py, backend/app/calculations/reference.py
"""Comparison, export and reference data checks. Run from backend/: python -m tests.test_reports"""
from datetime import date, timedelta
from io import BytesIO
from time import perf_counter

from openpyxl import load_workbook
from pydantic import ValidationError

from app.calculations.loan import amortise, summarise
from app.calculations.refinance import compare
from app.calculations.tracker import reconcile
from app.models.property import AnalysisRequest, CompareRequest, CostLine
from app.routes.property import analyse_property, compare_loans, export_workbook, options


def check_compare():
    """Switching pays off when the saving passes its cost, and a longer term is never a saving."""
    asked = {"balance_cents": 50_000_000, "months_left": 300, "current": {"name": "Now", "annual_rate": 0.065}, "offers": [
        {"name": "Cheaper", "annual_rate": 0.06, "upfront_cents": 30_000, "yearly_cents": 12_000, "cashback_cents": 100_000},
        {"name": "Longer", "annual_rate": 0.065, "term_months": 360},
        {"name": "Fixed", "annual_rate": 0.055, "fixed_months": 24, "revert_rate": 0.07}], "switching": {"discharge_cents": 35_000, "break_cents": 200_000}}
    now, cheaper, longer, fixed = compare_loans(CompareRequest(**asked))
    assert now["once_cents"] == 0 and now["pays_for_itself_month"] is None and cheaper["once_cents"] == 165_000
    interest = summarise(amortise(50_000_000, 0.06, 300, date.today()))["total_interest_cents"]
    assert abs(cheaper["cost_full_cents"] - (interest + 12_000 * 25 + 165_000)) <= 1
    # About $208 a month of interest less $10 of fees, against $1,650.
    assert cheaper["pays_for_itself_month"] == 9 and cheaper["saved_full_cents"] == now["cost_full_cents"] - cheaper["cost_full_cents"]
    assert longer["monthly_cents"] < now["monthly_cents"] and longer["cost_full_cents"] > now["cost_full_cents"]
    assert longer["longer_term"] and longer["pays_for_itself_month"] is None
    assert fixed["highest_payment_cents"] > fixed["monthly_cents"] and cheaper["fortnightly_cents"] == round(cheaper["monthly_cents"] * 12 / 26)
    # It works in whole months, so the day it starts can't change a figure.
    a, b = (compare(48_000_000, 300, asked["current"], asked["offers"], 0, day) for day in (date(2024, 2, 29), date(2031, 7, 1)))
    assert a == b


def check_export():
    """Five sheets of real numbers, with text that looks like a formula made safe."""
    request = AnalysisRequest(
        property={"dwelling": "unit", "state": "NSW", "price_cents": 50_000_000}, loan={"amount_cents": 40_000_000, "annual_rate": 0.06, "term_months": 24},
        income={"weekly_rent_cents": 50_000}, cost_lines=[{"id": "x", "label": "=HYPERLINK(1)", "amount_cents": 12_345}])
    book = load_workbook(BytesIO(export_workbook(request).body))
    assert book.sheetnames == ["Inputs", "Yearly", "Tax", "Selling", "Repayments"]
    inputs = {row[0]: row[1] for row in book["Inputs"].iter_rows(values_only=True)}
    assert inputs["Property: price"] == 500_000 and "'=HYPERLINK(1)" in inputs.values()
    assert book["Repayments"].max_row == 25 and all(cell.data_type != "f" for page in book for row in page.iter_rows() for cell in row)
    assert min(row[0] for row in book["Yearly"].iter_rows(min_row=2, min_col=9, max_col=9, values_only=True)) < 0
    # A cost the user called "Interest" gets its own column, and a control character in a label doesn't stop the file.
    plain = [row[4] for row in book["Yearly"].iter_rows(min_row=2, values_only=True)]
    named = request.model_copy(update={"cost_lines": [CostLine(id="interest", label="Interest\x0b", amount_cents=12_345)]})
    yearly = list(load_workbook(BytesIO(export_workbook(named).body))["Yearly"].iter_rows(values_only=True))
    assert [row[4] for row in yearly[1:]] == plain and len(yearly[0]) == len(book["Yearly"][1])


def check_limits():
    """Input the engine can't work with is refused, and a very large daily-interest loan doesn't overflow."""
    base = {"property": {"dwelling": "unit", "state": "NSW", "price_cents": 50_000_000}, "income": {"weekly_rent_cents": 50_000},
            "loan": {"amount_cents": 40_000_000, "annual_rate": 0.06, "term_months": 24}}
    for odd in ({"as_of": "9999-12-31"}, {"as_of": "0001-01-01"}, {"cost_lines": [{"id": "x", "label": "x", "amount_cents": 1, "actuals": {0: 5}}]}):
        try:
            AnalysisRequest(**base, **odd)
        except ValidationError:
            continue
        raise AssertionError(f"{odd} was accepted")
    big = {**base, "property": {**base["property"], "price_cents": 10_000_000_000}, "loan": {"amount_cents": 7_000_000_000, "annual_rate": 0.06, "term_months": 360, "interest_basis": "daily"}}
    assert analyse_property(AnalysisRequest(**big))["tax_years"]
    # 1,200 rows of redraws and interest: seconds before, now well under one.
    rows = [{"date": date(2000, 1, 1) + timedelta(days=k), "type": "redraw" if k < 600 else "interest", "amount_cents": 100 + k, "rate": None, "balance_cents": None} for k in range(1200)]
    started = perf_counter()
    reconcile(40_000_000, date(2000, 1, 1), 0.06, rows)
    assert perf_counter() - started < 2


def check_reference():
    """The history is in order, and somebody has checked it in the last 13 months."""
    data = options()["reference"]
    days = [row["date"] for row in data["cash_rate"]["rows"]]
    assert days == sorted(set(days)) and all(0 <= row["rate"] < 0.2 for row in data["cash_rate"]["rows"])
    assert [a["years"] for a in data["inflation"]["averages"]] == [10, 20, 30] and all(0.01 < a["rate"] < 0.06 for a in data["inflation"]["averages"])
    for part in ("cash_rate", "inflation"):
        age = (date.today() - date.fromisoformat(data[part]["checked"])).days
        assert age <= 395, f"{part} was last checked {age} days ago: update backend/app/data from its source"
    law = data["rules"]
    assert set(law["rent_rises"]) == {state["id"] for state in options()["states"]}
    for state, rule in law["rent_rises"].items():
        assert rule["every_months"] in (6, 12) and 28 <= rule["notice_days"] <= 90 and rule["source"].startswith("https://"), state
        assert rule["capped"] == (state == "ACT"), state
    assert law["lender_test"]["buffer"] == 0.03 and 0.03 < law["investor_rate"]["rate"] < 0.12
    age = (date.today() - date.fromisoformat(law["checked"])).days
    assert age <= 200, f"rules.json was last checked {age} days ago: check each source and update it"


if __name__ == "__main__":
    check_compare()
    check_export()
    check_limits()
    check_reference()
    print("report checks passed")
