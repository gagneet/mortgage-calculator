#!/usr/bin/env python3
"""
Australian Investment Property Monte Carlo v2
============================================

Models two or more Australian investment-property scenarios with stochastic:
- Mortgage interest rates
- Inflation
- Property growth / decline
- Rent growth
- Vacancy
- Maintenance / capex shocks
- Tax impact of negative gearing
- Capital Gains Tax under current and proposed rules

Default scenarios:
1. 2018 established property:
   - Purchase price: $500,000
   - Rent: $500/week
   - 80% LVR, 20-year principal-and-interest loan
   - Existing/current CGT and negative gearing rules by default

2. 2027 established property:
   - Purchase price: $750,000
   - Rent: $550/week
   - 80% LVR, 20-year principal-and-interest loan
   - Proposed negative gearing and CGT rules by default

3. 2027 new build:
   - Same as 2027 established, but new-build negative gearing retained

Run:
    python au_property_monte_carlo_v2.py

Outputs:
    ./outputs/summary.csv
    ./outputs/detailed_results.csv
    ./outputs/yearly_percentiles.csv
    ./outputs/*.png charts

Dependencies:
    pip install numpy pandas matplotlib

Notes:
- This is a modelling tool, not financial/tax advice.
- Policy details are implemented as editable assumptions because legislation and interpretation can change.
"""

from __future__ import annotations

from dataclasses import dataclass, asdict
from pathlib import Path
from typing import Dict, List, Literal, Optional, Tuple
import math
import argparse

import numpy as np
import pandas as pd

try:
    import matplotlib.pyplot as plt
except Exception:  # pragma: no cover
    plt = None


PolicyMode = Literal["current", "proposed", "proposed_new_build"]


@dataclass
class Scenario:
    name: str
    purchase_year: int
    purchase_price: float
    weekly_rent_start: float
    investor_age_start: int = 40

    lvr: float = 0.80
    loan_term_years: int = 20
    holding_years: int = 20

    stamp_duty_rate: float = 0.045       # simplified all-in transaction cost on buy
    selling_cost_rate: float = 0.020     # agent + legal + marketing, simplified

    policy_mode: PolicyMode = "current"

    # Tax assumptions
    marginal_tax_rate: float = 0.47      # top marginal incl Medicare, editable
    proposed_min_cgt_rate: float = 0.30

    # Ongoing costs
    property_management_rate: float = 0.07
    landlord_insurance_start: float = 1200
    council_rates_start: float = 2500
    strata_or_repairs_start: float = 2500
    maintenance_base_rate: float = 0.006  # annual base maintenance as % of property value
    maintenance_shock_prob: float = 0.08
    maintenance_shock_min: float = 4000
    maintenance_shock_max: float = 25000

    # Vacancy assumptions
    vacancy_weeks_mean: float = 1.5
    vacancy_weeks_sd: float = 1.5
    vacancy_weeks_max: float = 8.0


@dataclass
class MarketAssumptions:
    """
    Main stochastic assumptions.

    Use wide defaults, matching the user's suggested ranges:
    - Interest around 6.12%, with a large possible range
    - Inflation around 3.6%, with +/- about 3%
    - Property annual movement can be strongly positive or negative

    We use truncated normal processes rather than pure uniform ranges because
    extreme values should occur less often than moderate values.
    """

    current_interest_rate: float = 0.0612
    interest_rate_sd: float = 0.020      # annual stochastic noise
    interest_rate_floor: float = 0.0112  # 6.12% - 5%
    interest_rate_ceiling: float = 0.1112 # 6.12% + 5%
    interest_mean_reversion: float = 0.35
    interest_long_run_mean: float = 0.055

    current_inflation: float = 0.036
    inflation_sd: float = 0.018
    inflation_floor: float = 0.006       # 3.6% - 3%
    inflation_ceiling: float = 0.066     # 3.6% + 3%
    inflation_mean_reversion: float = 0.45
    inflation_long_run_mean: float = 0.026

    # Property growth: broad range. Mean set modestly positive, but each year can be negative.
    property_growth_mean: float = 0.045
    property_growth_sd: float = 0.075
    property_growth_floor: float = -0.10
    property_growth_ceiling: float = 0.10

    # Correlation between annual property growth and inflation.
    # Mild positive correlation as replacement cost/rents/inflation can support nominal prices,
    # but property cycles are not simply CPI.
    property_inflation_corr: float = 0.20

    # Rent growth linked partly to inflation, partly to rental market noise.
    rent_growth_alpha_to_inflation: float = 0.65
    rent_growth_extra_mean: float = 0.005
    rent_growth_sd: float = 0.025
    rent_growth_floor: float = -0.04
    rent_growth_ceiling: float = 0.12

    # Historical anchor paths can be used for first known years.
    # These are approximate defaults; replace with your actual RBA/ABS/CoreLogic series if desired.
    # For a 2018 purchase, the first 9 years can be anchored before future stochastic simulation.
    interest_anchor_by_year: Optional[Dict[int, float]] = None
    inflation_anchor_by_year: Optional[Dict[int, float]] = None
    property_growth_anchor_by_year: Optional[Dict[int, float]] = None


def default_market_assumptions(use_anchors: bool = True) -> MarketAssumptions:
    a = MarketAssumptions()
    if use_anchors:
        # Approximate investor mortgage-rate environment, not exact lender-specific rates.
        # Replace with your chosen source data if you want exact lender series.
        a.interest_anchor_by_year = {
            2018: 0.045,
            2019: 0.040,
            2020: 0.030,
            2021: 0.025,
            2022: 0.040,
            2023: 0.060,
            2024: 0.063,
            2025: 0.060,
            2026: 0.0612,
        }
        # Approximate annual CPI path. Replace with ABS actuals as desired.
        a.inflation_anchor_by_year = {
            2018: 0.019,
            2019: 0.018,
            2020: 0.009,
            2021: 0.035,
            2022: 0.078,
            2023: 0.041,
            2024: 0.028,
            2025: 0.036,
            2026: 0.042,
        }
        # Approximate broad dwelling-price path. Replace with city-specific data if desired.
        a.property_growth_anchor_by_year = {
            2018: -0.05,
            2019: 0.03,
            2020: 0.04,
            2021: 0.10,
            2022: -0.05,
            2023: 0.07,
            2024: 0.05,
            2025: 0.04,
            2026: 0.03,
        }
    return a


def default_scenarios() -> List[Scenario]:
    return [
        Scenario(
            name="2018_buy_500k_rent_500_current_rules",
            purchase_year=2018,
            purchase_price=500_000,
            weekly_rent_start=500,
            policy_mode="current",
        ),
        Scenario(
            name="2027_buy_750k_rent_550_established_proposed",
            purchase_year=2027,
            purchase_price=750_000,
            weekly_rent_start=550,
            policy_mode="proposed",
        ),
        Scenario(
            name="2027_buy_750k_rent_550_new_build_proposed",
            purchase_year=2027,
            purchase_price=750_000,
            weekly_rent_start=550,
            policy_mode="proposed_new_build",
        ),
    ]


def clipped_normal(rng: np.random.Generator, mean: float, sd: float, lo: float, hi: float) -> float:
    # Rejection sampling to avoid too much mass at bounds.
    for _ in range(30):
        x = rng.normal(mean, sd)
        if lo <= x <= hi:
            return float(x)
    return float(np.clip(x, lo, hi))


def mean_reverting_next(
    rng: np.random.Generator,
    current: float,
    long_run_mean: float,
    mean_reversion: float,
    sd: float,
    floor: float,
    ceiling: float,
) -> float:
    expected = current + mean_reversion * (long_run_mean - current)
    return clipped_normal(rng, expected, sd, floor, ceiling)


def annual_payment(principal: float, annual_rate: float, years_remaining: int) -> float:
    if principal <= 0 or years_remaining <= 0:
        return 0.0
    r = annual_rate
    n = years_remaining
    if abs(r) < 1e-9:
        return principal / n
    return principal * (r * (1 + r) ** n) / ((1 + r) ** n - 1)


def mortgage_step(balance: float, annual_rate: float, years_remaining: int) -> Tuple[float, float, float]:
    """
    Returns annual payment, interest component, principal component.
    The payment is recalculated yearly, like a variable-rate P&I loan reset.
    """
    if balance <= 0:
        return 0.0, 0.0, 0.0
    payment = annual_payment(balance, annual_rate, years_remaining)
    interest = balance * annual_rate
    principal = min(balance, max(0.0, payment - interest))
    return payment, interest, principal


def cgt_tax(
    scenario: Scenario,
    sale_price: float,
    purchase_price: float,
    cumulative_inflation_factor: float,
    purchase_year: int,
    sale_year: int,
    rng: np.random.Generator,
    value_at_1_jul_2027: Optional[float] = None,
) -> float:
    """
    Simplified CGT model.

    current:
      50% CGT discount after 12 months. Tax = 50% gain * marginal rate.

    proposed:
      indexed cost base. Tax = max(marginal rate? no, use proposed minimum rate assumption)
      Here: tax = real gain * proposed_min_cgt_rate.
      This matches a simplified reading of an indexed-gain minimum tax.

    transitional:
      If purchase before 2027 and policy_mode proposed, this implementation can split
      gain pre/post 2027 if value_at_1_jul_2027 is provided. For default 2018 scenario
      policy_mode is current so this does not apply.
    """
    nominal_gain = max(0.0, sale_price - purchase_price)

    if scenario.policy_mode == "current":
        taxable_gain = 0.50 * nominal_gain
        return taxable_gain * scenario.marginal_tax_rate

    # Proposed and proposed_new_build use indexed cost base in this simplified model.
    indexed_cost = purchase_price * cumulative_inflation_factor
    real_gain = max(0.0, sale_price - indexed_cost)
    return real_gain * scenario.proposed_min_cgt_rate


def simulate_one(
    scenario: Scenario,
    assumptions: MarketAssumptions,
    rng: np.random.Generator,
    run_id: int,
) -> Tuple[Dict[str, float], List[Dict[str, float]]]:

    loan = scenario.purchase_price * scenario.lvr
    equity_deposit = scenario.purchase_price - loan
    buy_cost = scenario.purchase_price * scenario.stamp_duty_rate

    balance = loan
    property_value = scenario.purchase_price
    weekly_rent = scenario.weekly_rent_start

    current_interest = (
        assumptions.interest_anchor_by_year.get(scenario.purchase_year, assumptions.current_interest_rate)
        if assumptions.interest_anchor_by_year
        else assumptions.current_interest_rate
    )
    current_inflation = (
        assumptions.inflation_anchor_by_year.get(scenario.purchase_year, assumptions.current_inflation)
        if assumptions.inflation_anchor_by_year
        else assumptions.current_inflation
    )

    cumulative_inflation = 1.0
    total_rent_received = 0.0
    total_mortgage_payments = 0.0
    total_interest = 0.0
    total_principal = 0.0
    total_opex = 0.0
    total_maintenance_shocks = 0.0
    total_tax_refunds_from_negative_gearing = 0.0
    total_carried_forward_losses = 0.0
    value_at_2027 = None

    yearly_rows: List[Dict[str, float]] = []

    for year_index in range(scenario.holding_years):
        calendar_year = scenario.purchase_year + year_index
        years_remaining = scenario.loan_term_years - year_index

        # Interest
        if assumptions.interest_anchor_by_year and calendar_year in assumptions.interest_anchor_by_year:
            annual_interest_rate = assumptions.interest_anchor_by_year[calendar_year]
            current_interest = annual_interest_rate
        else:
            current_interest = mean_reverting_next(
                rng,
                current_interest,
                assumptions.interest_long_run_mean,
                assumptions.interest_mean_reversion,
                assumptions.interest_rate_sd,
                assumptions.interest_rate_floor,
                assumptions.interest_rate_ceiling,
            )
            annual_interest_rate = current_interest

        # Inflation
        if assumptions.inflation_anchor_by_year and calendar_year in assumptions.inflation_anchor_by_year:
            inflation = assumptions.inflation_anchor_by_year[calendar_year]
            current_inflation = inflation
        else:
            current_inflation = mean_reverting_next(
                rng,
                current_inflation,
                assumptions.inflation_long_run_mean,
                assumptions.inflation_mean_reversion,
                assumptions.inflation_sd,
                assumptions.inflation_floor,
                assumptions.inflation_ceiling,
            )
            inflation = current_inflation

        cumulative_inflation *= (1 + inflation)

        # Property growth
        if assumptions.property_growth_anchor_by_year and calendar_year in assumptions.property_growth_anchor_by_year:
            property_growth = assumptions.property_growth_anchor_by_year[calendar_year]
        else:
            # Mild correlation: property growth mean is nudged up/down by inflation surprise.
            inflation_surprise = inflation - assumptions.inflation_long_run_mean
            prop_mean = assumptions.property_growth_mean + assumptions.property_inflation_corr * inflation_surprise
            property_growth = clipped_normal(
                rng,
                prop_mean,
                assumptions.property_growth_sd,
                assumptions.property_growth_floor,
                assumptions.property_growth_ceiling,
            )

        property_value *= (1 + property_growth)

        if calendar_year == 2027:
            value_at_2027 = property_value

        # Rent growth
        if year_index > 0:
            rent_growth_mean = (
                assumptions.rent_growth_alpha_to_inflation * inflation
                + assumptions.rent_growth_extra_mean
            )
            rent_growth = clipped_normal(
                rng,
                rent_growth_mean,
                assumptions.rent_growth_sd,
                assumptions.rent_growth_floor,
                assumptions.rent_growth_ceiling,
            )
            weekly_rent *= (1 + rent_growth)
        else:
            rent_growth = 0.0

        vacancy_weeks = clipped_normal(
            rng,
            scenario.vacancy_weeks_mean,
            scenario.vacancy_weeks_sd,
            0.0,
            scenario.vacancy_weeks_max,
        )

        gross_rent = weekly_rent * max(0.0, 52 - vacancy_weeks)
        property_management = gross_rent * scenario.property_management_rate

        # Operating costs indexed by inflation and property value where appropriate.
        cost_inflation_factor = cumulative_inflation
        rates = scenario.council_rates_start * cost_inflation_factor
        insurance = scenario.landlord_insurance_start * cost_inflation_factor
        strata_repairs_fixed = scenario.strata_or_repairs_start * cost_inflation_factor
        maintenance_base = property_value * scenario.maintenance_base_rate

        maintenance_shock = 0.0
        if rng.random() < scenario.maintenance_shock_prob:
            maintenance_shock = rng.uniform(scenario.maintenance_shock_min, scenario.maintenance_shock_max)

        opex = property_management + rates + insurance + strata_repairs_fixed + maintenance_base + maintenance_shock

        # Mortgage
        payment, interest, principal = mortgage_step(balance, annual_interest_rate, max(1, years_remaining))
        balance = max(0.0, balance - principal)

        # Taxable rental result: rent less deductible expenses and interest.
        # Principal repayment is cash outflow but not deductible.
        rental_taxable_profit = gross_rent - opex - interest

        if rental_taxable_profit < 0:
            rental_loss = -rental_taxable_profit

            if scenario.policy_mode in ("current", "proposed_new_build"):
                # Negative gearing benefit against salary income.
                tax_refund = rental_loss * scenario.marginal_tax_rate
                carried_forward_loss = 0.0
            else:
                # Proposed established-property rule: cannot offset salary;
                # carry forward to offset future residential property income/capital gains.
                tax_refund = 0.0
                carried_forward_loss = rental_loss
        else:
            tax_refund = 0.0
            # Positive rental profit can consume previously carried-forward losses.
            used_loss = min(total_carried_forward_losses, rental_taxable_profit)
            total_carried_forward_losses -= used_loss
            carried_forward_loss = 0.0

        total_carried_forward_losses += carried_forward_loss

        # Cashflow:
        # inflows: rent + tax refund
        # outflows: mortgage payment + opex
        cashflow_before_sale = gross_rent + tax_refund - payment - opex

        total_rent_received += gross_rent
        total_mortgage_payments += payment
        total_interest += interest
        total_principal += principal
        total_opex += opex
        total_maintenance_shocks += maintenance_shock
        total_tax_refunds_from_negative_gearing += tax_refund

        yearly_rows.append({
            "run_id": run_id,
            "scenario": scenario.name,
            "year": calendar_year,
            "investor_age": scenario.investor_age_start + year_index,
            "property_value": property_value,
            "property_growth": property_growth,
            "interest_rate": annual_interest_rate,
            "inflation": inflation,
            "weekly_rent": weekly_rent,
            "vacancy_weeks": vacancy_weeks,
            "gross_rent": gross_rent,
            "mortgage_payment": payment,
            "interest_paid": interest,
            "principal_paid": principal,
            "loan_balance": balance,
            "opex": opex,
            "maintenance_shock": maintenance_shock,
            "rental_taxable_profit": rental_taxable_profit,
            "negative_gearing_refund": tax_refund,
            "carried_forward_losses": total_carried_forward_losses,
            "cashflow_before_sale": cashflow_before_sale,
            "cumulative_inflation_factor": cumulative_inflation,
        })

    sale_price = property_value
    selling_cost = sale_price * scenario.selling_cost_rate

    tax_before_loss_offset = cgt_tax(
        scenario,
        sale_price=sale_price,
        purchase_price=scenario.purchase_price,
        cumulative_inflation_factor=cumulative_inflation,
        purchase_year=scenario.purchase_year,
        sale_year=scenario.purchase_year + scenario.holding_years,
        rng=rng,
        value_at_1_jul_2027=value_at_2027,
    )

    # Proposed carried-forward property losses can offset residential property gains.
    # We approximate this as reducing CGT dollar-for-dollar at the marginal/min CGT rate equivalent.
    if scenario.policy_mode == "proposed":
        loss_tax_value = total_carried_forward_losses * scenario.proposed_min_cgt_rate
        cgt_tax_payable = max(0.0, tax_before_loss_offset - loss_tax_value)
    else:
        cgt_tax_payable = tax_before_loss_offset

    net_sale_proceeds = sale_price - selling_cost - balance - cgt_tax_payable

    # Total cash actually contributed by investor:
    # deposit + stamp duty + all outflows minus rent and tax refunds, excluding sale proceeds.
    cumulative_pre_sale_cashflow = sum(r["cashflow_before_sale"] for r in yearly_rows)
    total_cash_contributed = equity_deposit + buy_cost - cumulative_pre_sale_cashflow
    # If cumulative_pre_sale_cashflow is positive, this reduces contributed cash.

    nominal_profit_after_tax = net_sale_proceeds - equity_deposit - buy_cost + cumulative_pre_sale_cashflow

    real_profit_after_tax = nominal_profit_after_tax / cumulative_inflation
    real_net_sale_proceeds = net_sale_proceeds / cumulative_inflation

    # Simple return on initial cash only and on total contributed cash.
    initial_cash = equity_deposit + buy_cost
    roi_on_initial_cash = nominal_profit_after_tax / initial_cash if initial_cash else np.nan
    roi_on_total_contributed_cash = (
        nominal_profit_after_tax / total_cash_contributed
        if total_cash_contributed > 0 else np.nan
    )

    # IRR over annual cashflows:
    # year 0 = -initial cash
    # annual cashflows = cashflow_before_sale
    # final includes net sale proceeds.
    irr_cashflows = [-initial_cash] + [r["cashflow_before_sale"] for r in yearly_rows]
    irr_cashflows[-1] += net_sale_proceeds

    try:
        irr = npf_irr(irr_cashflows)
    except Exception:
        irr = np.nan

    result = {
        "run_id": run_id,
        "scenario": scenario.name,
        "purchase_year": scenario.purchase_year,
        "sale_year": scenario.purchase_year + scenario.holding_years,
        "purchase_price": scenario.purchase_price,
        "sale_price": sale_price,
        "loan_amount": loan,
        "deposit": equity_deposit,
        "buy_cost": buy_cost,
        "selling_cost": selling_cost,
        "total_rent_received": total_rent_received,
        "total_mortgage_payments": total_mortgage_payments,
        "total_interest_paid": total_interest,
        "total_principal_paid": total_principal,
        "total_opex": total_opex,
        "total_maintenance_shocks": total_maintenance_shocks,
        "total_negative_gearing_refunds": total_tax_refunds_from_negative_gearing,
        "carried_forward_losses_end": total_carried_forward_losses,
        "cgt_tax_before_loss_offset": tax_before_loss_offset,
        "cgt_tax_payable": cgt_tax_payable,
        "net_sale_proceeds": net_sale_proceeds,
        "total_cash_contributed": total_cash_contributed,
        "nominal_profit_after_tax": nominal_profit_after_tax,
        "real_profit_after_tax": real_profit_after_tax,
        "real_net_sale_proceeds": real_net_sale_proceeds,
        "cumulative_inflation_factor": cumulative_inflation,
        "roi_on_initial_cash": roi_on_initial_cash,
        "roi_on_total_contributed_cash": roi_on_total_contributed_cash,
        "irr": irr,
        "final_loan_balance": balance,
    }

    return result, yearly_rows


def npf_irr(cashflows: List[float], guess_low: float = -0.95, guess_high: float = 1.50) -> float:
    """
    Simple bisection IRR to avoid requiring numpy-financial.
    Returns NaN if no sign change.
    """
    def npv(rate: float) -> float:
        return sum(cf / ((1 + rate) ** i) for i, cf in enumerate(cashflows))

    lo, hi = guess_low, guess_high
    f_lo, f_hi = npv(lo), npv(hi)

    # Expand upper bound if needed.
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


def run_simulation(
    scenarios: List[Scenario],
    assumptions: MarketAssumptions,
    n_runs: int,
    seed: int,
) -> Tuple[pd.DataFrame, pd.DataFrame]:
    rng = np.random.default_rng(seed)
    results = []
    yearly = []

    for scenario in scenarios:
        for run_id in range(n_runs):
            result, rows = simulate_one(scenario, assumptions, rng, run_id)
            results.append(result)
            yearly.extend(rows)

    return pd.DataFrame(results), pd.DataFrame(yearly)


def summarise(results: pd.DataFrame) -> pd.DataFrame:
    metrics = [
        "sale_price",
        "total_rent_received",
        "total_mortgage_payments",
        "total_interest_paid",
        "total_opex",
        "total_negative_gearing_refunds",
        "cgt_tax_payable",
        "net_sale_proceeds",
        "total_cash_contributed",
        "nominal_profit_after_tax",
        "real_profit_after_tax",
        "roi_on_initial_cash",
        "roi_on_total_contributed_cash",
        "irr",
    ]

    rows = []
    for scenario, g in results.groupby("scenario"):
        row = {"scenario": scenario, "runs": len(g)}
        for m in metrics:
            row[f"{m}_p10"] = g[m].quantile(0.10)
            row[f"{m}_p50"] = g[m].quantile(0.50)
            row[f"{m}_p90"] = g[m].quantile(0.90)
            row[f"{m}_mean"] = g[m].mean()
        row["prob_nominal_loss"] = float((g["nominal_profit_after_tax"] < 0).mean())
        row["prob_real_loss"] = float((g["real_profit_after_tax"] < 0).mean())
        row["prob_irr_below_3pct"] = float((g["irr"] < 0.03).mean())
        row["prob_irr_above_7pct"] = float((g["irr"] > 0.07).mean())
        rows.append(row)

    return pd.DataFrame(rows)


def yearly_percentiles(yearly: pd.DataFrame) -> pd.DataFrame:
    metrics = ["property_value", "weekly_rent", "interest_rate", "inflation", "loan_balance", "cashflow_before_sale"]
    rows = []
    for (scenario, year), g in yearly.groupby(["scenario", "year"]):
        row = {"scenario": scenario, "year": year}
        for m in metrics:
            row[f"{m}_p10"] = g[m].quantile(0.10)
            row[f"{m}_p50"] = g[m].quantile(0.50)
            row[f"{m}_p90"] = g[m].quantile(0.90)
        rows.append(row)
    return pd.DataFrame(rows)


def make_charts(results: pd.DataFrame, yearly_p: pd.DataFrame, outdir: Path) -> None:
    if plt is None:
        print("matplotlib not available; skipping charts.")
        return

    outdir.mkdir(parents=True, exist_ok=True)

    # Histogram: real profit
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

    # Fan charts by scenario for property value and cashflow.
    for scenario, g in yearly_p.groupby("scenario"):
        for metric, title in [
            ("property_value", "Property value fan chart"),
            ("weekly_rent", "Weekly rent fan chart"),
            ("cashflow_before_sale", "Annual cashflow before sale fan chart"),
        ]:
            fig = plt.figure(figsize=(10, 6))
            years = g["year"]
            p10 = g[f"{metric}_p10"]
            p50 = g[f"{metric}_p50"]
            p90 = g[f"{metric}_p90"]
            plt.fill_between(years, p10, p90, alpha=0.25, label="P10-P90")
            plt.plot(years, p50, label="Median")
            plt.title(f"{title}: {scenario}")
            plt.xlabel("Year")
            plt.ylabel(metric)
            plt.legend()
            plt.tight_layout()
            safe_name = scenario.replace("/", "_").replace(" ", "_")
            fig.savefig(outdir / f"{safe_name}_{metric}_fan.png", dpi=160)
            plt.close(fig)


def save_assumptions(scenarios: List[Scenario], assumptions: MarketAssumptions, outdir: Path) -> None:
    scenario_df = pd.DataFrame([asdict(s) for s in scenarios])
    scenario_df.to_csv(outdir / "scenario_assumptions.csv", index=False)

    market_dict = asdict(assumptions)
    # Store nested dicts as strings in a simple CSV.
    market_df = pd.DataFrame([{"assumption": k, "value": repr(v)} for k, v in market_dict.items()])
    market_df.to_csv(outdir / "market_assumptions.csv", index=False)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--runs", type=int, default=50000, help="Number of Monte Carlo runs per scenario")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--outdir", type=str, default="outputs")
    parser.add_argument("--no-anchors", action="store_true", help="Disable approximate 2018-2026 historical anchors")
    parser.add_argument("--no-charts", action="store_true")
    args = parser.parse_args()

    outdir = Path(args.outdir)
    outdir.mkdir(parents=True, exist_ok=True)

    scenarios = default_scenarios()
    assumptions = default_market_assumptions(use_anchors=not args.no_anchors)

    print(f"Running {args.runs:,} simulations per scenario...")
    results, yearly = run_simulation(scenarios, assumptions, n_runs=args.runs, seed=args.seed)

    summary = summarise(results)
    yearly_p = yearly_percentiles(yearly)

    results.to_csv(outdir / "detailed_results.csv", index=False)
    yearly.to_csv(outdir / "yearly_paths_sample_all_runs.csv", index=False)
    summary.to_csv(outdir / "summary.csv", index=False)
    yearly_p.to_csv(outdir / "yearly_percentiles.csv", index=False)
    save_assumptions(scenarios, assumptions, outdir)

    if not args.no_charts:
        make_charts(results, yearly_p, outdir)

    # Console-friendly summary.
    cols = [
        "scenario",
        "sale_price_p50",
        "total_rent_received_p50",
        "total_mortgage_payments_p50",
        "total_interest_paid_p50",
        "total_opex_p50",
        "total_negative_gearing_refunds_p50",
        "cgt_tax_payable_p50",
        "total_cash_contributed_p50",
        "nominal_profit_after_tax_p50",
        "real_profit_after_tax_p50",
        "irr_p50",
        "prob_real_loss",
    ]
    with pd.option_context("display.max_columns", None, "display.width", 220):
        print(summary[cols].to_string(index=False))

    print(f"\nSaved outputs to: {outdir.resolve()}")


if __name__ == "__main__":
    main()

