# @featuretrace:property-analysis — stamp duty, income tax and capital gains tax rules
# Layer: domain
# Data flow: after_tax() -> total_tax(), gain_tax(); analyse_property() -> stamp_duty_cents()
# Related: backend/app/calculations/returns.py, backend/tests/test_tax.py
"""Australian tax rules for one resident individual who owns an investment property.

UPDATE YEARLY. Money is cents. A tax year is named by the year it ends in: 2027 is 2026-27.
Capital gains and rental losses follow the Treasury Laws Amendment (Tax Reform No. 1) Act 2026
(No. 49 of 2026), as described in the government's explainer:
https://budget.gov.au/content/factsheets/download/tax-explainers-negative-gearing-capital-gains-tax.pdf
"""
import math
from datetime import date
from typing import Optional

REFORM_YEAR = 2028  # the first tax year under the new rules starts on 1 July 2027
LAST_GRANDFATHERED_CONTRACT = date(2026, 5, 12)  # contracts signed by 7:30pm AEST that day
MINIMUM_GAIN_TAX = 0.30
MEDICARE_LEVY = 0.02

# Investor scales: (price above, base duty, rate on the excess), in dollars. A base of None means the rate
# applies to the whole price. No concessions and no foreign buyer surcharges.
STAMP_DUTY = {
    "ACT": {
        "period": "2026-27", "source": "https://www.revenue.act.gov.au/duties/conveyance-duty/non-commercial-transfer-duty",
        "bands": [(0, 0, 0.012), (200_000, 2400, 0.022), (300_000, 4600, 0.034), (500_000, 11_400, 0.0432),
                  (750_000, 22_200, 0.059), (1_000_000, 36_950, 0.064), (1_455_000, None, 0.0454)],
    },
    "NSW": {
        "period": "2026-27",
        "source": "https://www.revenue.nsw.gov.au/taxes-duties-levies-royalties/transfer-duty/understanding-transfer-duty/calculate-transfer-duty",
        "bands": [(0, 0, 0.0125), (18_000, 225, 0.015), (38_000, 525, 0.0175), (103_000, 1662, 0.035),
                  (387_000, 11_602, 0.045), (1_290_000, 52_237, 0.055), (3_870_000, 194_137, 0.07)],
    },
    # Below $525,000 the Territory uses a formula instead of bands: see stamp_duty_cents.
    "NT": {
        "period": "rates not confirmed for 2026-27", "source": "https://treasury.nt.gov.au/dtf/territory-revenue-office/stamp-duty",
        "bands": [(525_000, None, 0.0495), (2_999_999, None, 0.0575), (4_999_999, None, 0.0595)],
    },
    "QLD": {
        "period": "current published scale", "source": "https://qro.qld.gov.au/duties/transfer-duty/calculate/rates/",
        "bands": [(5000, 0, 0.015), (75_000, 1050, 0.035), (540_000, 17_325, 0.045), (1_000_000, 38_025, 0.0575)],
    },
    "SA": {
        "period": "current published scale", "source": "https://www.revenuesa.sa.gov.au/stampduty/rate-of-stamp-duty",
        "bands": [(0, 0, 0.01), (12_000, 120, 0.02), (30_000, 480, 0.03), (50_000, 1080, 0.035), (100_000, 2830, 0.04),
                  (200_000, 6830, 0.0425), (250_000, 8955, 0.0475), (300_000, 11_330, 0.05), (500_000, 21_330, 0.055)],
    },
    "TAS": {
        "period": "scale published in 2013", "source": "https://www.sro.tas.gov.au/property-transfer-duties/rates-of-duty",
        "bands": [(0, 50, 0), (3000, 50, 0.0175), (25_000, 435, 0.0225), (75_000, 1560, 0.035), (200_000, 5935, 0.04),
                  (375_000, 12_935, 0.0425), (725_000, 27_810, 0.045)],
    },
    "VIC": {
        "period": "rates not confirmed for 2026-27",
        "source": "https://www.sro.vic.gov.au/rates-taxes-duties-and-levies/general-land-transfer-duty-property-rates-current-rates",
        "bands": [(0, 0, 0.014), (25_000, 350, 0.024), (130_000, 2870, 0.06), (960_000, None, 0.055), (2_000_000, 110_000, 0.065)],
    },
    "WA": {
        "period": "as at July 2026", "source": "https://www.wa.gov.au/organisation/department-of-treasury-and-finance/transfer-duty-assessment",
        "bands": [(0, 0, 0.019), (120_000, 2280, 0.0285), (150_000, 3135, 0.038), (360_000, 11_115, 0.0475), (725_000, 28_453, 0.0515)],
    },
}


def stamp_duty_cents(state: str, price_cents: int) -> int:
    """Duty an Australian investor pays on a home, charged on each $100 or part of $100."""
    if state == "NT" and price_cents <= 52_500_000:
        thousands = price_cents / 100_000
        return math.floor((0.06571441 * thousands**2 + 15 * thousands) * 100 + 0.5)
    duty = 0
    for above, base, rate in STAMP_DUTY[state]["bands"]:
        if price_cents <= above * 100:
            break
        start = 0 if base is None else above * 100
        hundreds = -(-(price_cents - start) // 10_000)
        duty = (base or 0) * 100 + hundreds * int(rate * 10_000 + 0.5)  # whole cents on each $100
    return duty


def income_tax(income_cents: float, tax_year: int) -> float:
    """Resident income tax after the low income tax offset, without the Medicare levy.

    ponytail: years before 2024-25 use the 2024-25 scale, and today's thresholds are held for later years.
    """
    income = max(0.0, income_cents / 100)
    lowest = 0.16 if tax_year <= 2026 else 0.15 if tax_year == 2027 else 0.14
    edges = [(18_200, lowest), (45_000, 0.30), (135_000, 0.37), (190_000, 0.45)]
    tops = [top for top, _ in edges[1:]] + [math.inf]
    tax = sum(max(0.0, min(income, top) - edge) * rate for (edge, rate), top in zip(edges, tops, strict=True))
    offset = 700 - 0.05 * min(max(income - 37_500, 0), 7500) - 0.015 * max(income - 45_000, 0)
    return max(0.0, tax - max(0.0, offset)) * 100


def total_tax(income_cents: float, tax_year: int) -> float:
    """Income tax plus the 2% Medicare levy, which phases in from $28,011 for a single person."""
    income = max(0.0, income_cents / 100)
    return income_tax(income_cents, tax_year) + max(0.0, min(MEDICARE_LEVY * income, 0.10 * (income - 28_011))) * 100


def losses_are_quarantined(tax_year: int, contract_date: date, new_build: bool) -> bool:
    """True when a rental loss can't reduce wages and must wait for property income."""
    return tax_year >= REFORM_YEAR and not new_build and contract_date > LAST_GRANDFATHERED_CONTRACT


def real_gain(proceeds: float, cost_base: float, index: float) -> float:
    """Gain over an indexed cost base. Indexation can cut a gain to nil but never creates a loss."""
    return max(0.0, proceeds - cost_base * index) or min(0.0, proceeds - cost_base)


def gain_tax(
    income_cents: float, discount_gain: float, indexed_gain: float, tax_year: int, *, rental_losses: float = 0, discount: float = 0.5,
    rate: Optional[float] = None,
) -> dict:
    """Tax on selling, on top of the year's other income.

    `discount_gain` is the gain before the 50% discount. `indexed_gain` is the gain from 1 July 2027 after
    indexation, which is taxed at 30% or more. A capital loss in one part reduces the other.
    With a `rate`, the whole gain is taxed at it. The 30% minimum is income tax, so Medicare comes on top of it, as it does
    when tax is worked out from income.
    """
    if indexed_gain < 0 or discount_gain < 0:
        both = discount_gain + indexed_gain
        discount_gain, indexed_gain = (max(0.0, both), 0.0) if indexed_gain < 0 else (0.0, max(0.0, both))
    old = discount_gain * (1 - discount)
    # ponytail: waiting rental losses reduce the indexed part first. The Act's order isn't in the explainer;
    # it only matters for the few months of growth between May 2026 and July 2027.
    new = max(0.0, indexed_gain - rental_losses)
    old = max(0.0, old - max(0.0, rental_losses - indexed_gain))
    if rate is not None:
        medicare = min(rate, MEDICARE_LEVY)
        return {"taxable_gain": old + new, "tax": (old + new) * rate + new * max(0.0, MINIMUM_GAIN_TAX - (rate - medicare))}
    income = max(0.0, income_cents)
    tax = total_tax(income + old + new, tax_year) - total_tax(income, tax_year)
    on_new = income_tax(income + old + new, tax_year) - income_tax(income + old, tax_year)
    return {"taxable_gain": old + new, "tax": tax + max(0.0, MINIMUM_GAIN_TAX * new - on_new)}
