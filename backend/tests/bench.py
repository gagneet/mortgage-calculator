# @featuretrace:property-analysis — how long one analysis takes
# Layer: test
# Data flow: analyse_property() -> timings
# Related: docs/decisions/engine-language.md
"""Time a 30-year analysis. It only reports. Run from backend/: python -m tests.bench"""
import statistics
import time

from app.models.property import AnalysisRequest
from app.routes.property import analyse_property

REQUEST = {
    "property": {"dwelling": "apartment", "state": "ACT", "price_cents": 57_490_000},
    "loan": {"amount_cents": 46_000_000, "annual_rate": 0.065, "term_months": 360, "extra_monthly_cents": 20_000, "rate_changes": [{"month": 25, "rate": 0.06}]},
    "income": {"weekly_rent_cents": 55_000}, "tax": {"other_income_cents": 10_000_000},
}


def main():
    """Print the median and 95th percentile of 200 runs."""
    request = AnalysisRequest(**REQUEST)
    times = []
    for _ in range(200):
        began = time.perf_counter()
        analyse_property(request)
        times.append((time.perf_counter() - began) * 1000)
    print(f"median {statistics.median(times):.1f} ms, 95th percentile {statistics.quantiles(times, n=20)[-1]:.1f} ms")


if __name__ == "__main__":
    main()
