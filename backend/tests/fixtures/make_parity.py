"""Write parity.json: a made-up property worked out the way a spreadsheet would, sharing no code with the app.

Nothing is rounded, as in a workbook, so the app is allowed $5 a year. Run it from backend/tests/fixtures.
"""
import json
from datetime import date, timedelta

LOAN, RATE, TERM, SETTLED = 520_000, 0.061, 336, date(2024, 6, 18)
RATES = [(date(2025, 2, 20), 0.0585), (date(2025, 5, 23), 0.056), (date(2026, 3, 19), 0.0585), (date(2027, 9, 9), 0.0525)]
LUMPS = [(date(2025, 8, 8), 25_000), (date(2028, 1, 14), 15_000)]
RENT, VACANCY, RENT_GROWTH, FEE, COST_GROWTH = 640, 2, 0.03, 0.07, 0.025
COSTS = {"strata": (4800, 2), "council_rates": (2100, 2), "insurance": (1500, 2), "maintenance": (900, 5)}  # yearly, first dearer year


def pmt(rate, months, amount):
    """Excel PMT."""
    r = rate / 12
    return amount * r / (1 - (1 + r) ** -months)


def month(k):
    """The 18th, k months after settlement."""
    y, m = divmod(SETTLED.year * 12 + SETTLED.month - 1 + k, 12)
    return date(y, m + 1, SETTLED.day)


def rate_on(day):
    """The rate in force on a day."""
    return [RATE, *(r for d, r in RATES if d <= day)][-1]


balance = planned = LOAN
paying = pmt(RATE, TERM, LOAN)
years, clears, current = {}, None, RATE
for k in range(TERM):
    start, end = month(k), month(k + 1)
    year = years.setdefault(start.year + (start.month >= 7), dict.fromkeys(["interest", "principal", "lump_sum", "rent", *COSTS, "management"], 0.0))
    for d, r in RATES:
        if start < d <= end:
            current = r
            paying = max(paying, pmt(r, TERM - k, planned))
    interest = lump = 0.0
    day = start
    while day < end and balance > 0:
        extra = sum(min(a, balance) for d, a in LUMPS if d == day)
        balance, lump = balance - extra, lump + extra
        interest += balance * rate_on(day) / 365
        day += timedelta(days=1)
    paid = min(paying, balance + interest)
    if balance > 0 and paid == balance + interest:
        clears = end.isoformat()
    balance += interest - paid
    # The plan pays only what is required, so a held repayment doesn't change it.
    required = pmt(current, TERM - k, planned) if planned > 0 else 0
    planned += planned * current / 12 - required
    grown = k // 12
    rent = RENT * (52 - VACANCY) * (1 + RENT_GROWTH) ** grown / 12
    year["interest"] += interest
    year["principal"] += paid - interest
    year["lump_sum"] += lump
    year["rent"] += rent
    year["management"] += rent * FEE
    for name, (amount, dearer) in COSTS.items():
        year[name] += amount * (1 + COST_GROWTH) ** max(0, grown + 2 - dearer) / 12
    year["balance"] = balance

request = {
    "property": {"dwelling": "townhouse", "state": "ACT", "price_cents": 65_000_000},
    "loan": {
        "amount_cents": LOAN * 100, "annual_rate": RATE, "term_months": TERM, "start_date": month(1).isoformat(), "interest_basis": "daily",
        "repayment_mode": "hold", "rate_changes": [{"date": d.isoformat(), "rate": r} for d, r in RATES],
        "lump_sums": [{"date": d.isoformat(), "amount_cents": a * 100} for d, a in LUMPS],
    },
    "income": {"weekly_rent_cents": RENT * 100, "vacancy_weeks": VACANCY, "management_rate": FEE, "growth_rate": RENT_GROWTH},
    "cost_lines": [{"id": n, "label": n, "amount_cents": a * 100, "grows_from_year": d} for n, (a, d) in COSTS.items()],
    "land_tax": {"applies": False}, "cost_growth_rate": COST_GROWTH, "purchase": {"settlement_date": SETTLED.isoformat()},
}
expected = [{"tax_year": name, **{k: round(v, 2) for k, v in row.items()}} for name, row in years.items()]
json.dump({"about": "Made-up property. Written by make_parity.py.", "request": request, "clears": clears, "years": expected},
          open("parity.json", "w"), indent=1)
