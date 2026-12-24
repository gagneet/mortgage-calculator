# @featuretrace:property-analysis — cash rate and inflation history with their sources
# Layer: domain
# Data flow: backend/app/data/*.json -> reference_data() -> GET /api/property/options
# Related: backend/app/routes/property.py, backend/tests/test_reports.py
"""Published figures that help to choose an assumption. UPDATE YEARLY from the source in each file.

City growth isn't here: the main property indexes don't allow their figures to be republished.
"""
import json
from functools import cache
from pathlib import Path

DATA = Path(__file__).parent.parent / "data"


@cache
def rules() -> dict:
    """Each state's rent increase rule, the lenders' test, and the published rates the reality check uses. UPDATE EVERY QUARTER."""
    return json.loads((DATA / "rules.json").read_text())


@cache
def reference_data() -> dict:
    """The cash rate history, and average inflation over 10, 20 and 30 years."""
    cash, cpi = (json.loads((DATA / name).read_text()) for name in ("cash_rate.json", "cpi.json"))
    index = [row["index"] for row in cpi["rows"]]
    return {
        "cash_rate": cash,
        "inflation": {
            "source": cpi["source"], "checked": cpi["checked"], "to": cpi["rows"][-1]["date"],
            "averages": [{"years": n, "rate": round((index[-1] / index[-1 - 4 * n]) ** (1 / n) - 1, 4)} for n in (10, 20, 30)],
        },
        "rules": rules(),
        "act_rent_limit_source": "https://www.act.gov.au/housing-planning-and-property/renting/during-a-tenancy",
    }
