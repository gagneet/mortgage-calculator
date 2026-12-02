from pathlib import Path
from textwrap import dedent
import zipfile, subprocess, sys, json, os, math

base = Path("/mnt/data")
pkg = base / "au_property_monte_carlo_v3_inputs_package"
pkg.mkdir(exist_ok=True)

script = pkg / "au_property_monte_carlo_v3.py"
readme = pkg / "README_v3.md"

# CSV input files
historical_rates = pkg / "historical_interest_rates.csv"
historical_cpi = pkg / "historical_cpi.csv"
property_growth = pkg / "property_growth_by_city.csv"
city_config = pkg / "city_config.csv"
scenario_config = pkg / "scenario_config.csv"
tax_config = pkg / "tax_policy_config.csv"
asset_config = pkg / "alternative_asset_config.csv"

historical_rates.write_text(dedent("""\
year,investor_pi_rate,source_note
2018,0.045,Approx placeholder. Replace with exact RBA F5/F6 investor P&I series.
2019,0.040,Approx placeholder. Replace with exact RBA F5/F6 investor P&I series.
2020,0.030,Approx placeholder. Replace with exact RBA F5/F6 investor P&I series.
2021,0.025,Approx placeholder. Replace with exact RBA F5/F6 investor P&I series.
2022,0.040,Approx placeholder. Replace with exact RBA F5/F6 investor P&I series.
2023,0.060,Approx placeholder. Replace with exact RBA F5/F6 investor P&I series.
2024,0.063,Approx placeholder. Replace with exact RBA F5/F6 investor P&I series.
2025,0.060,Approx placeholder. Replace with exact RBA F5/F6 investor P&I series.
2026,0.0612,RBA April 2026 investment P&I outstanding loans reported around 6.15%; 6.12% retained as user baseline.
"""), encoding="utf-8")

historical_cpi.write_text(dedent("""\
year,inflation,source_note
2018,0.019,Approx ABS annual CPI placeholder.
2019,0.018,Approx ABS annual CPI placeholder.
2020,0.009,Approx ABS annual CPI placeholder.
2021,0.035,Approx ABS annual CPI placeholder.
2022,0.078,Approx ABS annual CPI placeholder.
2023,0.041,Approx ABS annual CPI placeholder.
2024,0.028,Approx ABS annual CPI placeholder.
2025,0.036,Approx CPI placeholder.
2026,0.042,ABS April 2026 annual CPI was 4.2%; use as current annualised anchor.
"""), encoding="utf-8")

property_growth.write_text(dedent("""\
year,Australia,Canberra,Sydney,Melbourne,Brisbane,source_note
2018,-0.05,-0.02,-0.07,-0.06,0.00,Approx placeholders. Replace with ABS/CoreLogic/PropTrack city index.
2019,0.03,0.03,0.05,0.04,0.01,Approx placeholders. Replace with ABS/CoreLogic/PropTrack city index.
2020,0.04,0.05,0.03,0.02,0.04,Approx placeholders. Replace with ABS/CoreLogic/PropTrack city index.
2021,0.10,0.10,0.10,0.08,0.10,Capped at +10% for user stress-test bounds.
2022,-0.05,0.00,-0.08,-0.06,0.03,Approx placeholders. Replace with ABS/CoreLogic/PropTrack city index.
2023,0.07,0.01,0.07,0.02,0.10,Approx placeholders. Replace with ABS/CoreLogic/PropTrack city index.
2024,0.05,0.02,0.04,0.00,0.10,Approx placeholders. Replace with ABS/CoreLogic/PropTrack city index.
2025,0.04,0.02,0.04,0.02,0.08,Approx placeholders. Replace with ABS/CoreLogic/PropTrack city index.
2026,0.03,0.02,0.03,0.02,0.06,Approx current-year placeholder.
"""), encoding="utf-8")

city_config.write_text(dedent("""\
city,property_growth_mean,property_growth_sd,rent_growth_extra_mean,land_tax_start,land_tax_growth_extra
Australia,0.045,0.075,0.005,0,0.000
Canberra,0.040,0.070,0.004,3500,0.010
Sydney,0.045,0.080,0.005,0,0.000
Melbourne,0.035,0.080,0.004,0,0.000
Brisbane,0.050,0.085,0.006,0,0.000
"""), encoding="utf-8")

scenario_config.write_text(dedent("""\
name,city,purchase_year,purchase_price,weekly_rent_start,policy_mode,is_new_build,lvr,loan_term_years,holding_years,stamp_duty_rate,selling_cost_rate,land_tax_enabled,depreciation_enabled,building_value_share,capital_works_rate,plant_depreciation_years,investor_age_start
2018_buy_500k_rent_500_current_rules,Canberra,2018,500000,500,current,false,0.80,20,20,0.045,0.020,true,false,0.60,0.025,10,40
2027_buy_750k_rent_550_established_proposed,Canberra,2027,750000,550,proposed,false,0.80,20,20,0.045,0.020,true,false,0.60,0.025,10,40
2027_buy_750k_rent_550_new_build_proposed,Canberra,2027,750000,550,proposed_new_build,true,0.80,20,20,0.045,0.020,true,true,0.60,0.025,10,40
"""), encoding="utf-8")

tax_config.write_text(dedent("""\
key,value,note
marginal_tax_rate,0.47,Top marginal incl Medicare. Change for investor income.
proposed_min_cgt_rate,0.30,Simplified proposed minimum tax on indexed real gain.
current_cgt_discount,0.50,Current 50% CGT discount after >12 months.
proposed_cgt_uses_indexation,1,1 means inflation-index cost base under proposed rule.
negative_gearing_current_enabled,1,Current established/new property rental losses offset salary.
negative_gearing_proposed_established_enabled,0,Proposed established-property loss offset disabled; losses carried forward.
negative_gearing_proposed_new_build_enabled,1,Proposed new-build loss offset retained.
"""), encoding="utf-8")

asset_config.write_text(dedent("""\
asset,nominal_return_mean,nominal_return_sd,dividend_yield,tax_rate_on_income,cgt_discount,notes
ASX200_ETF,0.085,0.145,0.035,0.47,0.50,Broad Australian equity-style comparison placeholder.
Global_ETF,0.090,0.150,0.020,0.47,0.50,Global equity-style comparison placeholder.
High_Interest_Savings,0.045,0.010,0.045,0.47,0.00,Cash comparison placeholder.
"""), encoding="utf-8")

#!/usr/bin/env python3
"""
Australian Property Monte Carlo v3
==================================

V3 adds external CSV inputs for:
- Historical interest-rate anchors
- Historical CPI anchors
- City-specific property-growth anchors
- City-specific future assumptions
- Scenario configuration
- Tax-policy configuration
- Alternative asset comparison

Run:
    pip install numpy pandas matplotlib
    python au_property_monte_carlo_v3.py --runs 50000 --input-dir .

Outputs:
    outputs_v3/summary.csv
    outputs_v3/detailed_results.csv
    outputs_v3/yearly_percentiles.csv
    outputs_v3/alternative_asset_summary.csv
    outputs_v3/*.png
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
import argparse
import math
from typing import Dict, List, Tuple

import numpy as np
import pandas as pd

try:
    import matplotlib.pyplot as plt
except Exception:
    plt = None


@dataclass
class TaxConfig:
    marginal_tax_rate: float = 0.47
    proposed_min_cgt_rate: float = 0.30
    current_cgt_discount: float = 0.50
    proposed_cgt_uses_indexation: bool = True
    negative_gearing_current_enabled: bool = True
    negative_gearing_proposed_established_enabled: bool = False
    negative_gearing_proposed_new_build_enabled: bool = True


@dataclass
class Market:
    interest_rate_sd: float = 0.020
    interest_rate_floor: float = 0.0112
    interest_rate_ceiling: float = 0.1112
    interest_mean_reversion: float = 0.35
    interest_long_run_mean: float = 0.055

    inflation_sd: float = 0.018
    inflation_floor: float = 0.006
    inflation_ceiling: float = 0.066
    inflation_mean_reversion: float = 0.45
    inflation_long_run_mean: float = 0.026

    property_growth_floor: float = -0.10
    property_growth_ceiling: float = 0.10
    property_inflation_corr: float = 0.20

    rent_growth_alpha_to_inflation: float = 0.65
    rent_growth_sd: float = 0.025
    rent_growth_floor: float = -0.04
    rent_growth_ceiling: float = 0.12

    vacancy_weeks_mean: float = 1.5
    vacancy_weeks_sd: float = 1.5
    vacancy_weeks_max: float = 8.0

    property_management_rate: float = 0.07
    landlord_insurance_start: float = 1200
    council_rates_start: float = 2500
    strata_or_repairs_start: float = 2500
    maintenance_base_rate: float = 0.006
    maintenance_shock_prob: float = 0.08
    maintenance_shock_min: float = 4000
    maintenance_shock_max: float = 25000


def read_key_value_csv(path: Path) -> Dict[str, str]:
    df = pd.read_csv(path)
    return {str(r["key"]): str(r["value"]) for _, r in df.iterrows()}


def boolish(x) -> bool:
    return str(x).strip().lower() in ("1", "true", "yes", "y")


def load_tax_config(input_dir: Path) -> TaxConfig:
    path = input_dir / "tax_policy_config.csv"
    if not path.exists():
        return TaxConfig()
    kv = read_key_value_csv(path)
    return TaxConfig(
        marginal_tax_rate=float(kv.get("marginal_tax_rate", 0.47)),
        proposed_min_cgt_rate=float(kv.get("proposed_min_cgt_rate", 0.30)),
        current_cgt_discount=float(kv.get("current_cgt_discount", 0.50)),
        proposed_cgt_uses_indexation=boolish(kv.get("proposed_cgt_uses_indexation", "1")),
        negative_gearing_current_enabled=boolish(kv.get("negative_gearing_current_enabled", "1")),
        negative_gearing_proposed_established_enabled=boolish(kv.get("negative_gearing_proposed_established_enabled", "0")),
        negative_gearing_proposed_new_build_enabled=boolish(kv.get("negative_gearing_proposed_new_build_enabled", "1")),
    )


def load_anchors(input_dir: Path):
    rates = pd.read_csv(input_dir / "historical_interest_rates.csv")
    cpi = pd.read_csv(input_dir / "historical_cpi.csv")
    prop = pd.read_csv(input_dir / "property_growth_by_city.csv")
    rate_anchor = dict(zip(rates["year"].astype(int), rates["investor_pi_rate"].astype(float)))
    inflation_anchor = dict(zip(cpi["year"].astype(int), cpi["inflation"].astype(float)))
    return rate_anchor, inflation_anchor, prop


def load_city_config(input_dir: Path) -> pd.DataFrame:
    return pd.read_csv(input_dir / "city_config.csv").set_index("city")


def load_scenarios(input_dir: Path) -> pd.DataFrame:
    df = pd.read_csv(input_dir / "scenario_config.csv")
    for col in ["is_new_build", "land_tax_enabled", "depreciation_enabled"]:
        df[col] = df[col].map(boolish)
    return df


def clipped_normal(rng, mean, sd, lo, hi):
    for _ in range(30):
        x = rng.normal(mean, sd)
        if lo <= x <= hi:
            return float(x)
    return float(np.clip(x, lo, hi))


def mean_reverting_next(rng, current, long_run_mean, mean_reversion, sd, floor, ceiling):
    expected = current + mean_reversion * (long_run_mean - current)
    return clipped_normal(rng, expected, sd, floor, ceiling)


def annual_payment(principal, annual_rate, years_remaining):
    if principal <= 0 or years_remaining <= 0:
        return 0.0
    if abs(annual_rate) < 1e-9:
        return principal / years_remaining
    r = annual_rate
    n = years_remaining
    return principal * (r * (1 + r) ** n) / ((1 + r) ** n - 1)


def irr_bisection(cashflows, lo=-0.95, hi=1.5):
    def npv(rate):
        return sum(cf / ((1 + rate) ** i) for i, cf in enumerate(cashflows))
    f_lo, f_hi = npv(lo), npv(hi)
    for _ in range(20):
        if f_lo * f_hi <= 0:
            break
        hi *= 1.5
        f_hi = npv(hi)
    else:
        return float("nan")
    for _ in range(100):
        mid = (lo + hi) / 2
        f_mid = npv(mid)
        if abs(f_mid) < 1e-7:
            return mid
        if f_lo * f_mid <= 0:
            hi = mid
            f_hi = f_mid
        else:
            lo = mid
            f_lo = f_mid
    return (lo + hi) / 2


def negative_gearing_allowed(policy_mode: str, is_new_build: bool, tax: TaxConfig) -> bool:
    if policy_mode == "current":
        return tax.negative_gearing_current_enabled
    if policy_mode == "proposed_new_build" or is_new_build:
        return tax.negative_gearing_proposed_new_build_enabled
    return tax.negative_gearing_proposed_established_enabled


def cgt_tax(policy_mode, sale_price, purchase_price, inflation_factor, tax: TaxConfig):
    gain = max(0.0, sale_price - purchase_price)
    if policy_mode == "current":
        return gain * tax.current_cgt_discount * tax.marginal_tax_rate
    if tax.proposed_cgt_uses_indexation:
        indexed_cost = purchase_price * inflation_factor
        real_gain = max(0.0, sale_price - indexed_cost)
        return real_gain * tax.proposed_min_cgt_rate
    return gain * tax.proposed_min_cgt_rate


def simulate_property(
    scenario,
    city_row,
    rate_anchor,
    inflation_anchor,
    property_growth_table,
    tax: TaxConfig,
    market: Market,
    rng,
    run_id,
):
    city = scenario["city"]
    purchase_year = int(scenario["purchase_year"])
    holding_years = int(scenario["holding_years"])
    loan_term_years = int(scenario["loan_term_years"])
    purchase_price = float(scenario["purchase_price"])
    weekly_rent = float(scenario["weekly_rent_start"])
    lvr = float(scenario["lvr"])
    policy_mode = str(scenario["policy_mode"])
    is_new_build = bool(scenario["is_new_build"])

    loan = purchase_price * lvr
    deposit = purchase_price - loan
    buy_cost = purchase_price * float(scenario["stamp_duty_rate"])
    balance = loan
    property_value = purchase_price
    inflation_factor = 1.0

    current_interest = rate_anchor.get(purchase_year, 0.0612)
    current_inflation = inflation_anchor.get(purchase_year, 0.036)

    totals = dict(
        rent=0.0, mortgage=0.0, interest=0.0, principal=0.0, opex=0.0,
        tax_refunds=0.0, depreciation_deductions=0.0, land_tax=0.0,
        carried_losses=0.0
    )
    yearly = []
    cashflows = [-(deposit + buy_cost)]

    prop_anchor_by_year = {}
    if city in property_growth_table.columns:
        prop_anchor_by_year = dict(zip(property_growth_table["year"].astype(int), property_growth_table[city].astype(float)))

    for i in range(holding_years):
        year = purchase_year + i
        years_remaining = max(1, loan_term_years - i)

        if year in rate_anchor:
            interest_rate = rate_anchor[year]
            current_interest = interest_rate
        else:
            current_interest = mean_reverting_next(
                rng, current_interest, market.interest_long_run_mean, market.interest_mean_reversion,
                market.interest_rate_sd, market.interest_rate_floor, market.interest_rate_ceiling
            )
            interest_rate = current_interest

        if year in inflation_anchor:
            inflation = inflation_anchor[year]
            current_inflation = inflation
        else:
            current_inflation = mean_reverting_next(
                rng, current_inflation, market.inflation_long_run_mean, market.inflation_mean_reversion,
                market.inflation_sd, market.inflation_floor, market.inflation_ceiling
            )
            inflation = current_inflation

        inflation_factor *= (1 + inflation)

        if year in prop_anchor_by_year and not math.isnan(prop_anchor_by_year[year]):
            prop_growth = prop_anchor_by_year[year]
        else:
            mean = float(city_row["property_growth_mean"]) + market.property_inflation_corr * (inflation - market.inflation_long_run_mean)
            prop_growth = clipped_normal(
                rng, mean, float(city_row["property_growth_sd"]),
                market.property_growth_floor, market.property_growth_ceiling
            )

        property_value *= (1 + prop_growth)

        if i > 0:
            rent_growth_mean = market.rent_growth_alpha_to_inflation * inflation + float(city_row["rent_growth_extra_mean"])
            rent_growth = clipped_normal(rng, rent_growth_mean, market.rent_growth_sd, market.rent_growth_floor, market.rent_growth_ceiling)
            weekly_rent *= (1 + rent_growth)
        else:
            rent_growth = 0.0

        vacancy_weeks = clipped_normal(rng, market.vacancy_weeks_mean, market.vacancy_weeks_sd, 0, market.vacancy_weeks_max)
        gross_rent = weekly_rent * max(0, 52 - vacancy_weeks)

        payment = annual_payment(balance, interest_rate, years_remaining) if i < loan_term_years else 0.0
        interest = balance * interest_rate if i < loan_term_years else 0.0
        principal = min(balance, max(0, payment - interest))
        balance = max(0, balance - principal)

        property_management = gross_rent * market.property_management_rate
        rates = market.council_rates_start * inflation_factor
        insurance = market.landlord_insurance_start * inflation_factor
        fixed_repairs = market.strata_or_repairs_start * inflation_factor
        maintenance = property_value * market.maintenance_base_rate

        if rng.random() < market.maintenance_shock_prob:
            maintenance += rng.uniform(market.maintenance_shock_min, market.maintenance_shock_max)

        land_tax = 0.0
        if bool(scenario["land_tax_enabled"]):
            land_tax = float(city_row["land_tax_start"]) * inflation_factor * ((1 + float(city_row["land_tax_growth_extra"])) ** i)

        depreciation = 0.0
        if bool(scenario["depreciation_enabled"]):
            building_share = float(scenario["building_value_share"])
            depreciation += purchase_price * building_share * float(scenario["capital_works_rate"])
            plant_years = max(1, int(scenario["plant_depreciation_years"]))
            # simple diminishing plant depreciation proxy for first plant_years
            plant_value = purchase_price * 0.08
            if i < plant_years:
                depreciation += plant_value / plant_years

        opex_cash = property_management + rates + insurance + fixed_repairs + maintenance + land_tax

        # taxable rental result: depreciation deductible but not cash outflow
        taxable_rental = gross_rent - opex_cash - interest - depreciation
        if taxable_rental < 0:
            rental_loss = -taxable_rental
            if negative_gearing_allowed(policy_mode, is_new_build, tax):
                tax_refund = rental_loss * tax.marginal_tax_rate
                carried_added = 0.0
            else:
                tax_refund = 0.0
                carried_added = rental_loss
        else:
            tax_refund = 0.0
            used = min(totals["carried_losses"], taxable_rental)
            totals["carried_losses"] -= used
            carried_added = 0.0

        totals["carried_losses"] += carried_added

        cashflow = gross_rent + tax_refund - payment - opex_cash
        cashflows.append(cashflow)

        totals["rent"] += gross_rent
        totals["mortgage"] += payment
        totals["interest"] += interest
        totals["principal"] += principal
        totals["opex"] += opex_cash
        totals["tax_refunds"] += tax_refund
        totals["depreciation_deductions"] += depreciation
        totals["land_tax"] += land_tax

        yearly.append({
            "run_id": run_id,
            "scenario": scenario["name"],
            "year": year,
            "city": city,
            "property_value": property_value,
            "property_growth": prop_growth,
            "interest_rate": interest_rate,
            "inflation": inflation,
            "weekly_rent": weekly_rent,
            "gross_rent": gross_rent,
            "loan_balance": balance,
            "mortgage_payment": payment,
            "interest_paid": interest,
            "principal_paid": principal,
            "opex_cash": opex_cash,
            "land_tax": land_tax,
            "depreciation": depreciation,
            "taxable_rental": taxable_rental,
            "negative_gearing_refund": tax_refund,
            "cashflow_before_sale": cashflow,
            "cumulative_inflation_factor": inflation_factor,
        })

    sale_price = property_value
    selling_cost = sale_price * float(scenario["selling_cost_rate"])
    cgt_before_offset = cgt_tax(policy_mode, sale_price, purchase_price, inflation_factor, tax)

    # Approx loss offset against proposed CGT
    if policy_mode == "proposed":
        cgt_payable = max(0.0, cgt_before_offset - totals["carried_losses"] * tax.proposed_min_cgt_rate)
    else:
        cgt_payable = cgt_before_offset

    net_sale = sale_price - selling_cost - balance - cgt_payable
    cashflows[-1] += net_sale

    cumulative_pre_sale_cashflow = sum(cashflows[1:]) - net_sale
    total_cash_contributed = deposit + buy_cost - cumulative_pre_sale_cashflow
    nominal_profit = sum(cashflows)
    real_profit = nominal_profit / inflation_factor
    irr = irr_bisection(cashflows)

    result = {
        "run_id": run_id,
        "scenario": scenario["name"],
        "city": city,
        "purchase_year": purchase_year,
        "sale_year": purchase_year + holding_years,
        "purchase_price": purchase_price,
        "sale_price": sale_price,
        "deposit": deposit,
        "buy_cost": buy_cost,
        "total_rent_received": totals["rent"],
        "total_mortgage_payments": totals["mortgage"],
        "total_interest_paid": totals["interest"],
        "total_opex_cash": totals["opex"],
        "total_land_tax": totals["land_tax"],
        "total_depreciation_deductions": totals["depreciation_deductions"],
        "total_negative_gearing_refunds": totals["tax_refunds"],
        "carried_forward_losses_end": totals["carried_losses"],
        "selling_cost": selling_cost,
        "cgt_tax_payable": cgt_payable,
        "net_sale_proceeds": net_sale,
        "total_cash_contributed": total_cash_contributed,
        "nominal_profit_after_tax": nominal_profit,
        "real_profit_after_tax": real_profit,
        "irr": irr,
        "cumulative_inflation_factor": inflation_factor,
        "probability_marker_real_loss": 1 if real_profit < 0 else 0,
    }
    return result, yearly, cashflows


def simulate_alternative_assets(property_results: pd.DataFrame, input_dir: Path, seed: int):
    path = input_dir / "alternative_asset_config.csv"
    if not path.exists():
        return pd.DataFrame()
    cfg = pd.read_csv(path)
    rng = np.random.default_rng(seed + 999)
    rows = []
    # For each property run, invest the same total_cash_contributed spread evenly over 20 years.
    for _, prop in property_results.iterrows():
        for _, asset in cfg.iterrows():
            years = int(prop["sale_year"] - prop["purchase_year"])
            total_contrib = max(0.0, float(prop["total_cash_contributed"]))
            annual_contrib = total_contrib / years if years else total_contrib
            value = 0.0
            for y in range(years):
                value += annual_contrib
                ret = rng.normal(float(asset["nominal_return_mean"]), float(asset["nominal_return_sd"]))
                ret = np.clip(ret, -0.50, 0.50)
                value *= (1 + ret)
            # simplified CGT: tax only gains above contributions at asset cgt settings
            gain = max(0.0, value - total_contrib)
            tax = gain * (1 - float(asset["cgt_discount"])) * float(asset["tax_rate_on_income"])
            after_tax = value - tax
            real_after_tax = after_tax / float(prop["cumulative_inflation_factor"])
            rows.append({
                "run_id": prop["run_id"],
                "property_scenario": prop["scenario"],
                "asset": asset["asset"],
                "same_cash_contributed": total_contrib,
                "asset_nominal_after_tax": after_tax,
                "asset_real_after_tax": real_after_tax,
                "property_real_profit_after_tax": prop["real_profit_after_tax"],
            })
    return pd.DataFrame(rows)


def summarise(results: pd.DataFrame):
    metrics = [
        "sale_price", "total_rent_received", "total_mortgage_payments", "total_interest_paid",
        "total_opex_cash", "total_land_tax", "total_depreciation_deductions",
        "total_negative_gearing_refunds", "cgt_tax_payable", "total_cash_contributed",
        "nominal_profit_after_tax", "real_profit_after_tax", "irr"
    ]
    rows = []
    for scenario, g in results.groupby("scenario"):
        row = {"scenario": scenario, "runs": len(g)}
        for m in metrics:
            row[f"{m}_p10"] = g[m].quantile(0.10)
            row[f"{m}_p50"] = g[m].quantile(0.50)
            row[f"{m}_p90"] = g[m].quantile(0.90)
            row[f"{m}_mean"] = g[m].mean()
        row["prob_real_loss"] = (g["real_profit_after_tax"] < 0).mean()
        row["prob_irr_below_3pct"] = (g["irr"] < 0.03).mean()
        row["prob_irr_above_7pct"] = (g["irr"] > 0.07).mean()
        rows.append(row)
    return pd.DataFrame(rows)


def yearly_percentiles(yearly: pd.DataFrame):
    rows = []
    metrics = ["property_value", "weekly_rent", "interest_rate", "inflation", "loan_balance", "cashflow_before_sale"]
    for (scenario, year), g in yearly.groupby(["scenario", "year"]):
        row = {"scenario": scenario, "year": year}
        for m in metrics:
            row[f"{m}_p10"] = g[m].quantile(0.10)
            row[f"{m}_p50"] = g[m].quantile(0.50)
            row[f"{m}_p90"] = g[m].quantile(0.90)
        rows.append(row)
    return pd.DataFrame(rows)


def make_charts(results, yearly_p, alt, outdir):
    if plt is None:
        return
    for metric, title in [
        ("real_profit_after_tax", "Real after-tax profit distribution"),
        ("irr", "IRR distribution"),
        ("total_cash_contributed", "Total investor cash contributed distribution"),
    ]:
        fig = plt.figure(figsize=(10, 6))
        for scenario, g in results.groupby("scenario"):
            plt.hist(g[metric].dropna(), bins=60, alpha=0.45, label=scenario)
        plt.title(title)
        plt.xlabel(metric)
        plt.ylabel("Simulation count")
        plt.legend()
        plt.tight_layout()
        fig.savefig(outdir / f"{metric}_histogram.png", dpi=160)
        plt.close(fig)

    for scenario, g in yearly_p.groupby("scenario"):
        for metric in ["property_value", "weekly_rent", "cashflow_before_sale"]:
            fig = plt.figure(figsize=(10, 6))
            years = g["year"].values
            plt.fill_between(years, g[f"{metric}_p10"].values, g[f"{metric}_p90"].values, alpha=0.25, label="P10-P90")
            plt.plot(years, g[f"{metric}_p50"].values, label="Median")
            plt.title(f"{metric} fan chart: {scenario}")
            plt.xlabel("Year")
            plt.ylabel(metric)
            plt.legend()
            plt.tight_layout()
            fig.savefig(outdir / f"{scenario}_{metric}_fan.png".replace("/", "_"), dpi=160)
            plt.close(fig)

    if alt is not None and not alt.empty:
        fig = plt.figure(figsize=(10, 6))
        for asset, g in alt.groupby("asset"):
            plt.hist(g["asset_real_after_tax"].dropna(), bins=60, alpha=0.45, label=asset)
        plt.title("Alternative asset real after-tax ending value")
        plt.xlabel("real_after_tax_value")
        plt.ylabel("Simulation count")
        plt.legend()
        plt.tight_layout()
        fig.savefig(outdir / "alternative_assets_real_after_tax_histogram.png", dpi=160)
        plt.close(fig)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--runs", type=int, default=50000)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--input-dir", type=str, default=".")
    parser.add_argument("--outdir", type=str, default="outputs_v3")
    parser.add_argument("--no-charts", action="store_true")
    args = parser.parse_args()

    input_dir = Path(args.input_dir)
    outdir = Path(args.outdir)
    outdir.mkdir(parents=True, exist_ok=True)

    tax = load_tax_config(input_dir)
    market = Market()
    rate_anchor, inflation_anchor, property_growth_table = load_anchors(input_dir)
    city_config = load_city_config(input_dir)
    scenarios = load_scenarios(input_dir)

    rng = np.random.default_rng(args.seed)
    results, yearly = [], []
    for _, s in scenarios.iterrows():
        city_row = city_config.loc[s["city"]]
        for run_id in range(args.runs):
            r, y, _ = simulate_property(s, city_row, rate_anchor, inflation_anchor, property_growth_table, tax, market, rng, run_id)
            results.append(r)
            yearly.extend(y)

    results_df = pd.DataFrame(results)
    yearly_df = pd.DataFrame(yearly)
    summary_df = summarise(results_df)
    yearly_p = yearly_percentiles(yearly_df)

    alt_df = simulate_alternative_assets(results_df, input_dir, args.seed)
    alt_summary = pd.DataFrame()
    if not alt_df.empty:
        alt_summary = alt_df.groupby(["property_scenario", "asset"]).agg(
            asset_real_after_tax_p10=("asset_real_after_tax", lambda s: s.quantile(0.10)),
            asset_real_after_tax_p50=("asset_real_after_tax", lambda s: s.quantile(0.50)),
            asset_real_after_tax_p90=("asset_real_after_tax", lambda s: s.quantile(0.90)),
            same_cash_contributed_p50=("same_cash_contributed", "median"),
        ).reset_index()

    results_df.to_csv(outdir / "detailed_results.csv", index=False)
    yearly_df.to_csv(outdir / "yearly_paths_all_runs.csv", index=False)
    summary_df.to_csv(outdir / "summary.csv", index=False)
    yearly_p.to_csv(outdir / "yearly_percentiles.csv", index=False)
    alt_df.to_csv(outdir / "alternative_asset_results.csv", index=False)
    alt_summary.to_csv(outdir / "alternative_asset_summary.csv", index=False)

    if not args.no_charts:
        make_charts(results_df, yearly_p, alt_df, outdir)

    cols = [
        "scenario", "sale_price_p50", "total_rent_received_p50", "total_interest_paid_p50",
        "total_negative_gearing_refunds_p50", "total_cash_contributed_p50",
        "real_profit_after_tax_p50", "irr_p50", "prob_real_loss"
    ]
    with pd.option_context("display.max_columns", None, "display.width", 240):
        print(summary_df[cols].to_string(index=False))
    print(f"\nSaved to {outdir.resolve()}")


if __name__ == "__main__":
    main()
