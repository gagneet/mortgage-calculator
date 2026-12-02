#!/usr/bin/env python3
"""Write ../golden.fixture.json: zero-volatility runs of property_model.py that the JS port must reproduce.

Usage (from this folder, with numpy + pandas installed):  python make_golden.py
"""
from __future__ import annotations

import copy
import json
from pathlib import Path

import numpy as np
import pandas as pd

from property_model import simulate_property_run

HERE = Path(__file__).parent
CITY = {"property_growth_mean": 0.04, "property_growth_sd": 0.0, "rent_growth_extra_mean": 0.005,
        "land_tax_start": 3500, "land_tax_growth_extra": 0.01}
BASE = dict(name="golden", city="X", purchase_year=2030, purchase_price=750000, lvr=0.8, loan_term_years=20,
            stamp_duty_rate=0.045, selling_cost_rate=0.02, land_tax_enabled=True, depreciation_enabled=True,
            building_value_share=0.6, capital_works_rate=0.025, plant_depreciation_years=10)
CASES = {"negatively_geared": dict(weekly_rent_start=550, holding_years=20),
         "positively_geared": dict(weekly_rent_start=1400, holding_years=25)}
MODES = [("current", False), ("proposed", False), ("proposed_new_build", True)]


def zero_volatility(cfg: dict) -> dict:
    c = copy.deepcopy(cfg)
    m = c["market"]
    m["interest"]["sd"] = m["inflation"]["sd"] = m["rent_growth"]["sd"] = 0
    m["vacancy"]["sd_weeks"] = 0
    m["costs"]["maintenance_shock_probability"] = 0
    return c


def camel(name: str) -> str:
    head, *rest = name.split("_")
    return head + "".join(p.title() for p in rest)


def main() -> None:
    cfg = zero_volatility(json.loads((HERE / "config.json").read_text()))
    keys = ["sale_price", "total_rent_received", "total_mortgage_payments", "total_interest_paid", "total_opex_cash",
            "total_land_tax", "total_depreciation_deductions", "total_negative_gearing_refunds",
            "total_rental_income_tax", "carried_forward_losses_end", "cgt_tax_payable", "net_sale_proceeds",
            "total_cash_contributed", "nominal_profit_after_tax", "real_profit_after_tax", "irr",
            "cumulative_inflation_factor"]
    out = {"city": {camel(k): v for k, v in CITY.items()}, "cases": {}}
    for case, extra in CASES.items():
        scenario = {**BASE, **extra}
        out["cases"][case] = {"scenario": {camel(k): v for k, v in scenario.items() if k not in ("name", "city")},
                              "expected": {}}
        for mode, new_build in MODES:
            s = pd.Series({**scenario, "policy_mode": mode, "is_new_build": new_build})
            result, _ = simulate_property_run(s, pd.Series(CITY), {}, {}, pd.DataFrame({"year": []}), cfg,
                                              np.random.default_rng(0), 0)
            out["cases"][case]["expected"][mode] = {camel(k): float(result[k]) for k in keys}
    (HERE.parent / "golden.fixture.json").write_text(json.dumps(out, indent=2) + "\n")


if __name__ == "__main__":
    main()
