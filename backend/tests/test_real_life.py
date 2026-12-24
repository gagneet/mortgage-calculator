# @featuretrace:property-analysis — a made-up property with the awkward parts of a real one
# Layer: test
# Data flow: real_life fixture -> analyse_property(), reconcile_statement(), export_workbook()
# Related: backend/app/calculations/loan.py, backend/app/calculations/tracker.py
"""Real-life checks. Run from backend/: python -m tests.test_real_life"""
import json
from copy import deepcopy
from io import BytesIO
from pathlib import Path

from openpyxl import load_workbook

from app.models.property import AnalysisRequest, Loan
from app.routes.property import analyse_property, export_workbook, reconcile_statement

CASE = json.loads((Path(__file__).parent / "fixtures" / "real_life.json").read_text())


def run(**changes) -> dict:
    """Analyse the property with some sections changed."""
    body = deepcopy(CASE["request"])
    for name, value in changes.items():
        body[name] = body.get(name, {}) | value if isinstance(value, dict) else value
    return analyse_property(AnalysisRequest(**body))


def by_year(result: dict) -> dict[int, dict]:
    """The tax years by name."""
    return {row["tax_year"]: row for row in result["tax_years"]}


def pending(task: str, check):
    """A check that waits for a later task. It has to fail until then, so that no mark is left behind."""
    try:
        check()
    except (AssertionError, KeyError, ValueError):
        return
    raise AssertionError(f"{check.__name__} passes now, so take off its {task} mark")


def check_loan():
    """The minimum, the balance and the interest agree with the bank, with and without its statement."""
    count = len(CASE["closings"])
    # A PDF statement lists weekend charges on the day they were due, the 16th.
    dated = [r | {"date": r["date"][:8] + "16"} if r["type"] in ("interest", "repayment") and r["date"][8:] in ("17", "18") else r
             for r in CASE["request"]["loan"]["statement"]["rows"]]
    tracked = run(loan={"statement": CASE["request"]["loan"]["statement"] | {"rows": dated}})["months"]
    assert tracked["closing_cents"][:count] == CASE["closings"]
    for each in CASE["minimums"]:
        assert tracked["required_cents"][each["month"] - 1] == each["cents"], each
    loan = CASE["request"]["loan"]
    rows = loan["statement"]["rows"]
    planned = run(loan={
        "statement": None, "rate_changes": [{"date": r["date"], "rate": r["rate"]} for r in rows if r["type"] == "rate_change"],
        "lump_sums": [{"date": r["date"], "amount_cents": r["amount_cents"] * (1 if r["type"] == "extra" else -1)} for r in rows if r["type"] in ("extra", "redraw")],
    })["months"]
    for month, cents in enumerate(CASE["interests"], 1):
        if month not in CASE["dishonoured"]:
            assert abs(planned["interest_cents"][month - 1] - cents) <= 5, month
    assert reconcile_statement(Loan(**loan))["balance_cents"] == CASE["closings"][-1]
    assert count == 30 and tracked["annual_rate"][count] == 0.0725


def check_totals():
    """Every yearly figure is the sum of its months, on the page and in Excel."""
    result = run()
    months = result["months"]
    for name in ("rent_cents", "interest_cents", "principal_cents", "lump_sum_cents"):
        for year, row in by_year(result).items():
            assert row[name] == sum(v for v, y in zip(months[name], months["tax_year"], strict=True) if y == year), (name, year)
    for name, values in months["costs"].items():
        for year, row in by_year(result).items():
            assert row["costs"][name] == sum(v for v, y in zip(values, months["tax_year"], strict=True) if y == year), (name, year)
    sheet = load_workbook(BytesIO(export_workbook(AnalysisRequest(**CASE["request"])).body))["Yearly"]
    head, *lines = sheet.iter_rows(values_only=True)
    for column, name in ((2, "rent_cents"), (3, "total_costs_cents"), (4, "interest_cents")):
        assert [round(line[column] * 100) for line in lines] == [row[name] for row in result["tax_years"]], head[column]


def weekend_dates():
    """Weekend charges count towards the month they were due."""
    months = run()["months"]
    assert months["closing_cents"][:len(CASE["closings"])] == CASE["closings"] and months["interest_cents"][:len(CASE["interests"])] == CASE["interests"]
    checked = reconcile_statement(Loan(**CASE["request"]["loan"]))
    assert not any(row["interest_differs"] for row in checked["rows"])


def check_bank_interest():
    """With a statement, the deduction is what the bank charged between 1 July and 30 June."""
    charged = {2024: 0, 2025: 0, 2026: 0}
    for row in CASE["request"]["loan"]["statement"]["rows"]:
        year = int(row["date"][:4]) + (row["date"][5:7] >= "07")
        if row["type"] == "interest" and year in charged:
            charged[year] += row["amount_cents"]
    years = by_year(run())
    assert {year: years[year]["deductions"]["interest_cents"] for year in charged} == charged
    checked = reconcile_statement(Loan(**CASE["request"]["loan"], bank_interest={2025: charged[2025] - 5_000}))["interest_years"]
    assert checked[1] == {"tax_year": 2025, "charged_cents": charged[2025], "bank_cents": charged[2025] - 5_000}


def zero_year():
    """A year with no water bills leaves the later ones alone."""
    lines = [line | ({"actuals": {2025: 0}} if line["id"] == "water" else {}) for line in CASE["request"]["cost_lines"]]
    years = by_year(run(cost_lines=lines))
    assert years[2025]["costs"]["water_cents"] == 0 and years[2026]["costs"]["water_cents"] == 80_000


def work_in_report():
    """Building work that the surveyor already counted isn't claimed again."""
    schedule = [{"tax_year": 2025, "diminishing_cents": 1_200_000, "prime_cents": 900_000, "building_cents": 800_000}]
    years = by_year(run(tax={"schedule": schedule}, purchase={"building_work_in_report": True}))
    assert years[2025]["deductions"]["building_cents"] == 800_000


def changing_levies():
    """Half-yearly levies become quarterly, with two special levies."""
    strata = CASE["request"]["cost_lines"][0] | {
        "changes": [{"from": "2025-07-01", "amount_cents": 420_000, "times_a_year": 4}],
        "bills": [{"date": "2025-02-10", "amount_cents": 150_000, "note": "Lift", "one_off": True}, {"date": "2025-11-20", "amount_cents": 90_000, "note": "Paint", "one_off": True}]}
    years = by_year(run(cost_lines=[strata, CASE["request"]["cost_lines"][1]]))
    assert [years[y]["costs"]["strata_cents"] for y in (2025, 2026, 2027)] == [510_000, 510_000, 420_000]


def rent_by_date():
    """Rent that changes in the middle of a tax year."""
    rent = CASE["rent"]
    years = by_year(run(income={"rent_changes": rent["changes"], "first_payment_date": rent["first"]}))
    assert [years[y]["rent_cents"] for y in (2024, 2025)] == [rent["years"]["2024"], rent["years"]["2025"]]


def two_agents():
    """The second agent's rate applies from the day they start."""
    result = run(income={"management_changes": [{"date": "2025-07-16", "rate": 0.066}]})
    months = result["months"]
    late = [k for k, start in enumerate(months["start"]) if start >= "2025-07-16"]
    assert abs(months["costs"]["management_cents"][late[0]] - months["rent_cents"][late[0]] * 0.066) <= 1


def owners_reports():
    """Each owner claims the figures in their own report."""
    owners = [owner | {"schedule": [{"tax_year": 2025, "diminishing_cents": cents, "prime_cents": cents}]}
              for owner, cents in zip(CASE["request"]["tax"]["owners"], (900_000, 38_000), strict=True)]
    years = by_year(run(tax={"owners": owners}, purchase={"building_work_cents": 0}))
    assert years[2025]["deductions"]["building_cents"] == 938_000


if __name__ == "__main__":
    check_loan()
    check_totals()
    check_bank_interest()
    weekend_dates()
    zero_year()
    work_in_report()
    pending("T140", changing_levies)
    pending("T141", rent_by_date)
    pending("T144", two_agents)
    pending("T145", owners_reports)
    print("real-life checks passed")
