# @featuretrace:property-analysis — loan options: held repayments, lump sums, daily interest, offset and statements
# Layer: test
# Data flow: test cases -> amortise(), reconcile(), known_months()
# Related: backend/app/calculations/loan.py, backend/app/calculations/tracker.py
"""Loan option checks. Run from backend/: python -m tests.test_loan"""
from datetime import date

from pydantic import ValidationError

from app.calculations.loan import amortise, due_dates, summarise
from app.calculations.tracker import known_months, reconcile
from app.models.property import Loan
from app.routes.property import reconcile_statement

START = date(2024, 7, 4)
DRAWN = date(2024, 6, 4)


def reference(*args, rate=0.06, term=360, **options) -> list[dict]:
    """The $500,000 reference loan at 6% over 30 years."""
    rows = amortise(50_000_000, rate, term, START, *args, **options)
    for row in rows:  # holds for every option
        assert row["closing_cents"] == row["opening_cents"] + row["interest_cents"] - row["payment_cents"] - row["lump_sum_cents"]
        assert row["closing_cents"] >= 0 and all(type(v) is int for k, v in row.items() if k.endswith("_cents"))
    return rows


def near(cents: float, dollars: float, within: float = 5):
    """Compare cents with expected dollars."""
    assert abs(cents / 100 - dollars) <= within, (cents / 100, dollars)


def rejected(**changes) -> str:
    """The message when a loan is refused."""
    try:
        Loan(**{"amount_cents": 50_000_000, "annual_rate": 0.06, "term_months": 360, "start_date": START} | changes)
    except ValidationError as error:
        return str(error)
    raise AssertionError(f"accepted {changes}")


def check_repayments():
    """Holding the repayment, lump sums and redraws."""
    plain = summarise(reference())
    near(plain["first_payment_cents"], 2997.76, 0)
    near(plain["total_interest_cents"], 579_186.25)
    falls = [{"month": 13, "rate": 0.05}]
    reset, held = summarise(reference(falls)), reference(falls, repayment_mode="hold")
    assert reset["months"] == 360 and len(held) == 291
    near(reset["total_interest_cents"], 472_386.14)
    near(summarise(held)["total_interest_cents"], 372_092.59)
    assert {r["payment_cents"] for r in held[:-1]} == {299_776}
    rises = reference([{"month": 13, "rate": 0.07}], repayment_mode="hold")
    assert rises[12]["payment_cents"] == rises[12]["required_cents"] > 299_776 and rises[-1]["closing_cents"] == 0
    assert reference(repayment_mode="hold", repayment_cents=300_000)[0]["payment_cents"] == 300_000

    lump = reference(lump_sums=[{"month": 6, "amount_cents": 1_000_000}])
    assert len(lump) == 342
    near(summarise(lump)["total_interest_cents"], 533_275.63)
    assert len(reference(lump_sums=[{"month": 6, "amount_cents": 90_000_000}])) == 6
    # A redraw can't take the balance above the schedule, by month or by date.
    for when in ({"month": 6}, {"date": date(2024, 12, 10)}):
        drawn = reference(lump_sums=[{"month": 3, "amount_cents": 1_000_000}, when | {"amount_cents": -5_000_000}])
        assert sum(r["lump_sum_cents"] for r in drawn[:3]) == 1_000_000 and len(drawn) <= 360
        assert all(r["closing_cents"] <= p["closing_cents"] for r, p in zip(drawn, reference()))
    late = [{"month": 400, "amount_cents": 5}, {"date": date(2090, 1, 1), "amount_cents": 5}]
    assert reference([{"month": 400, "rate": 0.09}], lump_sums=late) == reference()


def check_minimum():
    """At a rate change the lender works the minimum out from what is really owed."""
    changes = [{"month": 13, "rate": 0.065}, {"month": 25, "rate": 0.075}]
    def with_lumps(*more: dict) -> list[dict]:
        return reference(changes, repayment_mode="hold", repayment_cents=320_000, lump_sums=[{"month": 6, "amount_cents": 1_000_000}, *more])

    rows = with_lumps()
    assert (rows[12]["required_cents"], rows[24]["required_cents"]) == (307_501, 337_696)
    assert rows[-1]["date"] == "2054-06-04" and summarise(rows)["total_interest_cents"] == 72_145_099
    assert with_lumps({"month": 14, "amount_cents": -5_000_000})[13]["lump_sum_cents"] == -1_302_414  # still limited by the schedule
    assert with_lumps({"month": 14, "amount_cents": -500_000})[24]["required_cents"] == 341_458


def check_lenders_minimum():
    """The lender's own figure wins from its date until the next rate change."""
    changes = [{"month": 13, "rate": 0.065}, {"month": 25, "rate": 0.075}]
    rows = reference(changes, minimums=[{"date": date(2025, 9, 4), "amount_cents": 320_000}])
    plain = reference(changes)
    assert [r["required_cents"] for r in rows[13:15]] == [plain[13]["required_cents"], 320_000] and rows[14]["payment_cents"] == 320_000
    # The next rate change starts from the balance again, which is lower after ten larger repayments.
    assert rows[24]["required_cents"] < plain[24]["required_cents"] and rows[25]["required_cents"] == rows[24]["required_cents"]


def check_interest():
    """Daily interest, interest-only, offset and repayments more often than monthly."""
    daily = reference(interest_basis="daily", funded=DRAWN)
    near(daily[0]["interest_cents"], 2465.75, 0)
    near(daily[1]["interest_cents"], 2545.23, 0)
    near(reference()[0]["interest_cents"], 2500, 0)
    assert len(daily) == 360 and daily[-1]["closing_cents"] == 0
    # $500,000 for ten days at 6%, then twenty at 7%, on a balance that drops by $100,000 after another five.
    mixed = reference([{"date": date(2024, 6, 14), "rate": 0.07}], interest_basis="daily", funded=DRAWN,
                      lump_sums=[{"date": date(2024, 6, 19), "amount_cents": 10_000_000}])
    near(mixed[0]["interest_cents"], (500_000 * 0.06 * 10 + 500_000 * 0.07 * 5 + 400_000 * 0.07 * 15) / 365, 0.01)

    only = reference(interest_only_months=60)
    near(only[0]["payment_cents"], 2500, 0)
    near(only[60]["payment_cents"], 3221.51, 0)
    near(summarise(only)["total_interest_cents"], 616_450.99)
    assert summarise(only, 60)["payment_after_interest_only_cents"] == only[60]["payment_cents"]
    assert reference([{"month": 13, "rate": 0.072}], interest_only_months=60)[12]["payment_cents"] == 300_000

    offset = reference(offset_cents=2_000_000)
    assert len(offset) == 330
    near(summarise(offset)["total_interest_cents"], 489_152.77)
    assert all(r["interest_cents"] == 0 for r in reference(offset_cents=90_000_000))
    assert len(reference(offset_monthly_cents=50_000)) < 330

    half = summarise(reference(frequency="fortnightly", funded=DRAWN))
    assert abs(half["payments"] - 638) <= 4, half["payments"]
    # 6% x 14/365 a fortnight costs $451,801.67; charging it once a month, as banks do, costs a little less.
    near(half["total_interest_cents"], 451_801.67, 2000)
    same = summarise(reference(frequency="fortnightly", accelerated=False, funded=DRAWN))
    near(same["total_interest_cents"], 572_470.69, 3000)  # 776 payments of $1,383.58, counted the same way
    assert summarise(reference(frequency="weekly", funded=DRAWN))["total_interest_cents"] < half["total_interest_cents"]


def check_dates():
    """Dated changes, duplicates and month ends."""
    assert due_dates(date(2024, 1, 31), 3) == (date(2024, 1, 31), date(2024, 2, 29), date(2024, 3, 31))
    by_date = reference([{"date": date(2025, 6, 10), "rate": 0.05}])
    assert by_date == reference([{"month": 13, "rate": 0.05}])  # 4 July 2025 is the first repayment on or after it
    twice = [{"date": "2025-06-10", "rate": 0.05}, {"date": "2025-06-20", "rate": 0.055}]
    assert "Two rate changes fall in July 2025" in rejected(rate_changes=twice)
    Loan(amount_cents=1, annual_rate=0, term_months=360, start_date=START, interest_basis="daily", rate_changes=twice)
    assert "either a date or a loan month" in rejected(rate_changes=[{"date": "2025-06-10", "month": 3, "rate": 0.05}])
    assert "either a date or a loan month" in rejected(lump_sums=[{"amount_cents": 1}])
    assert "shorter than the loan" in rejected(interest_only_months=12, term_months=12)


def check_statement():
    """Real rows give a balance and checks, and the projection carries on from them."""
    plan = reference(interest_basis="daily", funded=DRAWN)
    rows = [row for r in plan[:6] for row in (
        {"date": date.fromisoformat(r["date"]), "type": "interest", "amount_cents": r["interest_cents"]},
        {"date": date.fromisoformat(r["date"]), "type": "repayment", "amount_cents": r["payment_cents"]})]
    good = reconcile(50_000_000, DRAWN, 0.06, rows)
    assert good["balance_cents"] == plan[5]["closing_cents"] and not any(r["interest_differs"] for r in good["rows"])
    known, late = known_months(50_000_000, DRAWN, rows, due_dates(START, 360), 50_000_000)
    assert reference(interest_basis="daily", funded=DRAWN, known=known)[6:] == plan[6:] and not late and len(known) == 6

    # A redraw that the bank's interest ignores shows up as a repeated difference.
    ghost = [*rows, {"date": date(2024, 9, 10), "type": "redraw", "amount_cents": 2_000_000}]
    seen = reconcile(50_000_000, DRAWN, 0.06, ghost)
    assert seen["ignored_redraws"] == [date(2024, 9, 10)] and sum(r["interest_differs"] for r in seen["rows"]) == 3
    # A payment of the same size on that day explains it.
    found = reconcile(50_000_000, DRAWN, 0.06, [*ghost, {"date": date(2024, 9, 10), "type": "extra", "amount_cents": 2_000_000}])
    assert not found["ignored_redraws"] and not any(r["interest_differs"] for r in found["rows"])
    wrong = [{**rows[0], "balance_cents": 1}]
    assert reconcile(50_000_000, DRAWN, 0.06, wrong)["rows"][0]["balance_differs"]
    bounced = [*rows, {"date": rows[-1]["date"], "type": "dishonour", "amount_cents": rows[-1]["amount_cents"]}]
    assert reconcile(50_000_000, DRAWN, 0.06, bounced)["balance_cents"] == good["balance_cents"] + rows[-1]["amount_cents"]

    # Listed on Sunday 5 July 2026, it still counts for Saturday the 4th. An extra payment counts from its own day.
    sunday = date(2026, 7, 5)
    listed = [{"date": sunday, "type": "interest", "amount_cents": 246_575}, {"date": sunday, "type": "repayment", "amount_cents": 320_000},
              {"date": sunday, "type": "extra", "amount_cents": 100_000}]
    months, late = known_months(50_000_000, date(2026, 6, 4), listed, due_dates(START, 360), 50_000_000)
    assert months[25] == {"interest_cents": 246_575, "payment_cents": 320_000, "closing_cents": 49_926_575, "instalments": 1,
                          "regular_cents": 320_000, "charged": [(sunday, 246_575)], "by_june_cents": 0}
    assert late == [{"date": sunday, "amount_cents": 100_000}]
    assert reconcile(50_000_000, date(2026, 6, 4), 0.06, listed, due_dates(START, 360))["rows"][0]["difference_cents"] == 0
    # A statement that opens on the day itself keeps the Sunday lines with that month too.
    assert known_months(50_000_000, date(2026, 7, 4), listed, due_dates(START, 360), 50_000_000)[0][25] == {"closing_cents": 49_926_575}

    # $20,000 ahead at the last row, and missed repayments still clear the loan by the end of its term.
    loan = Loan(amount_cents=50_000_000, annual_rate=0.06, term_months=360, start_date=START, interest_basis="daily", statement={
        "opened": DRAWN, "opening_cents": 50_000_000, "rows": [*rows, {"date": date(2024, 12, 20), "type": "extra", "amount_cents": 2_000_000}]})
    assert reconcile_statement(loan)["ahead_cents"] == 2_000_000
    behind, _ = known_months(50_000_000, DRAWN, [r for r in rows if r["type"] == "interest"], due_dates(START, 360), 50_000_000)
    owing = reference(interest_basis="daily", funded=DRAWN, known=behind)
    assert owing[-1]["closing_cents"] == 0 and owing[6]["payment_cents"] > plan[6]["payment_cents"] and owing[-1]["payment_cents"] < 1_000_000
    # Only a balance, with no rows: the projection is corrected on that day.
    only, _ = known_months(45_000_000, date(2025, 7, 4), [], due_dates(START, 360), 50_000_000)
    assert reference(known=only)[13]["opening_cents"] == 45_000_000


if __name__ == "__main__":
    check_repayments()
    check_minimum()
    check_lenders_minimum()
    check_interest()
    check_dates()
    check_statement()
    print("loan checks passed")
