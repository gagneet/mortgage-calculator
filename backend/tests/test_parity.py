# @featuretrace:property-analysis — the yearly report against a whole workbook
# Layer: test
# Data flow: parity fixture -> analyse_property() -> tax_years
# Related: backend/app/calculations/ledger.py, backend/app/calculations/property.py
"""Workbook parity. Run from backend/: python -m tests.test_parity

It checks a made-up property. Set PARITY_FILE to check a private workbook kept outside this public repository.
"""
import json
import os
from pathlib import Path

from app.models.property import AnalysisRequest
from app.routes.property import analyse_property

LOAN_LINES = {"interest": "interest_cents", "principal": "principal_cents", "lump_sum": "lump_sum_cents", "balance": "loan_balance_cents"}


def check_parity():
    """Loan figures match within $5 a year, rent and costs to the dollar, and the loan clears in the same month."""
    case = json.loads(Path(os.environ.get("PARITY_FILE", Path(__file__).parent / "fixtures" / "parity.json")).read_text())
    result = analyse_property(AnalysisRequest(**case["request"]))
    assert result["loan"]["paid_off"][:7] == case["clears"][:7], (result["loan"]["paid_off"], case["clears"])
    rows = {row["tax_year"]: row for row in result["tax_years"]}
    assert set(rows) == {year["tax_year"] for year in case["years"]}
    for year in case["years"]:
        row = rows[year["tax_year"]]
        for name, dollars in year.items():
            if name == "tax_year":
                continue
            loan = name in LOAN_LINES
            got = (row[LOAN_LINES[name]] if loan else row["rent_cents"] if name == "rent" else row["costs"][f"{name}_cents"]) / 100
            assert abs(got - dollars) <= (5 if loan else 1), (year["tax_year"], name, got, dollars)


if __name__ == "__main__":
    check_parity()
    print("parity checks passed")
