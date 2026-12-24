"""Write real_life.json: a made-up apartment with the awkward parts of a real one, sharing no code with the app.

Every amount is invented. Interest is charged to the due date and rounded to a cent, as a bank does, but weekend
charges are listed a day later. Run it from backend/tests/fixtures.
"""
import json
import math
from datetime import date, timedelta

LOAN, INSURANCE, RATE, TERM, SETTLED = 540_000_00, 9_000_00, 0.0625, 360, date(2024, 2, 16)
HELD, MONTHS = 3_600_00, 30
RATES = [(date(2024, 5, 21), 0.065), (date(2024, 11, 19), 0.0675), (date(2025, 3, 7), 0.065),
         (date(2025, 6, 12), 0.0625), (date(2026, 2, 13), 0.065), (date(2026, 5, 15), 0.0725)]
EXTRA = (date(2024, 8, 29), 15_000_00)
SAME_DAY = (date(2025, 1, 24), 2_000_00)  # paid in and redrawn on one day
BOUNCED = date(2025, 9, 16)  # reversed two days later and paid again after five


def pmt(rate, months, cents):
    """Excel PMT, up to the next cent."""
    r = rate / 12
    return math.ceil(round(cents * r / (1 - (1 + r) ** -months), 6))


def month(k):
    """The 16th, k months after settlement."""
    y, m = divmod(SETTLED.year * 12 + SETTLED.month - 1 + k, 12)
    return date(y, m + 1, SETTLED.day)


def posted(day):
    """The bank lists a weekend charge on the next day."""
    return day + timedelta(days=1) if day.weekday() >= 5 else day


def tax_year(day):
    """The year the day's tax year ends in."""
    return day.year + (day.month >= 7)


events = {EXTRA[0]: [("extra", EXTRA[1])], SAME_DAY[0]: [("extra", SAME_DAY[1]), ("redraw", SAME_DAY[1])],
          BOUNCED + timedelta(days=2): [("dishonour", HELD)], BOUNCED + timedelta(days=5): [("repayment", HELD)]}
balance, rate, minimum = LOAN + INSURANCE, RATE, pmt(RATE, TERM, LOAN + INSURANCE)
rows, minimums, closings, interests = [], [], [], []
for k in range(MONTHS):
    start, end, opening, accrued = month(k), month(k + 1), balance, 0.0
    day = start
    while day < end:
        for kind, cents in events.get(day, []) if day > start else []:
            rows.append((day, kind, cents, None))
            balance += -cents if kind in ("extra", "repayment") else cents
        rate = [RATE, *(r for d, r in RATES if d <= day)][-1]
        accrued += balance * rate / 365
        day += timedelta(days=1)
    for d, r in RATES:
        if start < d <= end:
            rows.append((d, "rate_change", 0, r))
            minimum = pmt(r, TERM - k, opening)
            minimums.append({"month": k + 1, "cents": minimum})
    interest, paid = round(accrued), max(HELD, minimum)
    balance += interest - paid
    rows += [(posted(end), "interest", interest, None), (posted(end), "repayment", paid, None)]
    interests.append(interest)
    closings.append(balance)
order = {"interest": 0, "repayment": 1}
rows.sort(key=lambda row: (row[0], order.get(row[1], 2)))

WORDS = {"interest": "Interest Charged", "repayment": "Repayment/payment", "extra": "Extra repayment", "redraw": "Redraw", "dishonour": "Repayment dishonoured"}
lines = ['"Transaction Date","Description","Amount","Balance"']
for day, kind, cents, new_rate in reversed(rows):  # newest first, and no balances
    words = WORDS.get(kind) or f"Change in Interest Rate on {day:%d/%m/%y} to {new_rate * 100:.3f}% Per Annum"
    amount = 0 if new_rate else cents / 100 * (1 if kind in ("extra", "repayment") else -1)
    lines.append(f'"{day:%d/%m/%Y}","{words}","{amount:g}","0"' if amount == int(amount) else f'"{day:%d/%m/%Y}","{words}","{amount:.2f}","0"')

# Rent is paid each fortnight from 1 March 2024, and changes with the fourteenth payment.
FIRST_RENT, WEEKLY, NEW_WEEKLY = date(2024, 3, 1), 580_00, 600_00
CHANGED = FIRST_RENT + timedelta(days=13 * 14)
rent = {2024: 0, 2025: 0}
day = FIRST_RENT
while day <= date(2025, 6, 30):
    rent[tax_year(day)] += 2 * (NEW_WEEKLY if day >= CHANGED else WEEKLY)
    day += timedelta(days=14)

request = {
    "property": {"dwelling": "apartment", "state": "ACT", "price_cents": 675_000_00, "block_value_cents": 6_000_000_00, "unit_entitlement": 0.0125},
    "loan": {
        "amount_cents": LOAN, "lmi_cents": INSURANCE, "lmi_borrowed": True, "annual_rate": RATE, "term_months": TERM,
        "start_date": month(1).isoformat(), "interest_basis": "daily", "repayment_mode": "hold", "repayment_cents": HELD,
        "statement": {"opened": SETTLED.isoformat(), "opening_cents": LOAN + INSURANCE, "rows": [
            {"date": d.isoformat(), "type": kind, "amount_cents": cents} | ({"rate": r} if r else {}) for d, kind, cents, r in rows]},
    },
    "income": {"weekly_rent_cents": WEEKLY, "paid": "fortnightly", "vacancy_weeks": 0, "management_rate": 0.077, "growth_rate": 0},
    "cost_lines": [{"id": "strata", "label": "Strata", "amount_cents": 3_600_00, "times_a_year": 2, "due_month": 3, "growth_rate": 0},
                   {"id": "water", "label": "Water", "amount_cents": 800_00, "times_a_year": 4, "growth_rate": 0}],
    "purchase": {"contract_date": "2022-03-10", "settlement_date": SETTLED.isoformat(), "building_work_cents": 12_000_00, "rebate_cents": 10_000_00,
                 "adjustments_cents": 700_00, "searches_cents": 420_00, "new_build": True},
    "tax": {"owners": [{"share": 0.99, "other_income_cents": 11_000_000}, {"share": 0.01, "other_income_cents": 4_000_000}]},
    "as_of": "2026-09-01",
}
json.dump({
    "about": "Made-up property. Written by make_real_life.py.", "request": request,
    "minimums": minimums, "closings": closings, "interests": interests, "dishonoured": [k + 1 for k in range(MONTHS) if month(k + 1) == BOUNCED or month(k) == BOUNCED],
    "rent": {"changes": [{"date": CHANGED.isoformat(), "weekly_cents": NEW_WEEKLY}], "first": FIRST_RENT.isoformat(), "years": rent},
    "csv": "\n".join(lines),
    # Price and changes, less the deposit in two parts and the allowance, plus what the seller had paid ahead.
    "settlement": {"price_cents": 675_000_00, "deposits": [{"date": "2022-03-10", "amount_cents": 20_000_00}, {"date": "2023-03-10", "amount_cents": 47_500_00}],
                   "rates_cents": 450_00, "water_cents": -50_00, "strata_cents": 300_00, "certificate_cents": 350_00, "platform_cents": 70_00,
                   "changes_cents": 12_000_00, "allowance_cents": 10_000_00, "balance_due_cents": 610_620_00},
}, open("real_life.json", "w"), indent=1)
