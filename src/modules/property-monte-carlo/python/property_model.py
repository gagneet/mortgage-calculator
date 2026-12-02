from __future__ import annotations

import math
from typing import Any

import numpy as np
import pandas as pd

from utils import annual_payment, clipped_normal, irr_bisection, mean_reverting_next


def negative_gearing_allowed(policy_mode: str, is_new_build: bool, tax_cfg: dict[str, Any]) -> bool:
    ng = tax_cfg["negative_gearing"]
    if policy_mode == "current":
        return bool(ng["current"])
    if policy_mode == "proposed_new_build" or is_new_build:
        return bool(ng["proposed_new_build"])
    return bool(ng["proposed_established"])


def cgt_tax(policy_mode: str, sale_price: float, purchase_price: float, inflation_factor: float, tax_cfg: dict[str, Any]) -> float:
    gain = max(0.0, sale_price - purchase_price)
    if policy_mode == "current":
        return gain * float(tax_cfg["current_cgt_discount"]) * float(tax_cfg["marginal_tax_rate"])

    if bool(tax_cfg["proposed_cgt_uses_indexation"]):
        indexed_cost = purchase_price * inflation_factor
        real_gain = max(0.0, sale_price - indexed_cost)
        return real_gain * float(tax_cfg["proposed_min_cgt_rate"])

    return gain * float(tax_cfg["proposed_min_cgt_rate"])


def simulate_property_run(
    scenario: pd.Series,
    city_row: pd.Series,
    rate_anchor: dict[int, float],
    inflation_anchor: dict[int, float],
    property_growth_table: pd.DataFrame,
    cfg: dict[str, Any],
    rng: np.random.Generator,
    run_id: int,
) -> tuple[dict[str, float], list[dict[str, float]]]:

    market = cfg["market"]
    tax = cfg["tax"]

    city = str(scenario["city"])
    name = str(scenario["name"])
    purchase_year = int(scenario["purchase_year"])
    purchase_price = float(scenario["purchase_price"])
    weekly_rent = float(scenario["weekly_rent_start"])
    lvr = float(scenario["lvr"])
    loan_term_years = int(scenario["loan_term_years"])
    holding_years = int(scenario["holding_years"])
    policy_mode = str(scenario["policy_mode"])
    is_new_build = bool(scenario["is_new_build"])

    loan = purchase_price * lvr
    deposit = purchase_price - loan
    buy_cost = purchase_price * float(scenario["stamp_duty_rate"])
    balance = loan
    property_value = purchase_price
    inflation_factor = 1.0

    current_interest = rate_anchor.get(purchase_year, float(market["interest"]["current_rate"]))
    current_inflation = inflation_anchor.get(purchase_year, float(market["inflation"]["current_rate"]))

    if city in property_growth_table.columns:
        prop_anchor_by_year = dict(zip(property_growth_table["year"].astype(int), property_growth_table[city].astype(float)))
    else:
        prop_anchor_by_year = {}

    totals = {
        "rent": 0.0,
        "mortgage": 0.0,
        "interest": 0.0,
        "principal": 0.0,
        "opex": 0.0,
        "land_tax": 0.0,
        "depreciation": 0.0,
        "tax_refunds": 0.0,
        "carried_losses": 0.0,
        "rental_tax": 0.0,
    }

    yearly_rows: list[dict[str, float]] = []
    cashflows = [-(deposit + buy_cost)]

    for i in range(holding_years):
        year = purchase_year + i
        years_remaining = max(1, loan_term_years - i)

        if year in rate_anchor:
            interest_rate = float(rate_anchor[year])
            current_interest = interest_rate
        else:
            interest_rate = mean_reverting_next(
                rng,
                current_interest,
                float(market["interest"]["long_run_mean"]),
                float(market["interest"]["mean_reversion"]),
                float(market["interest"]["sd"]),
                float(market["interest"]["floor"]),
                float(market["interest"]["ceiling"]),
            )
            current_interest = interest_rate

        if year in inflation_anchor:
            inflation = float(inflation_anchor[year])
            current_inflation = inflation
        else:
            inflation = mean_reverting_next(
                rng,
                current_inflation,
                float(market["inflation"]["long_run_mean"]),
                float(market["inflation"]["mean_reversion"]),
                float(market["inflation"]["sd"]),
                float(market["inflation"]["floor"]),
                float(market["inflation"]["ceiling"]),
            )
            current_inflation = inflation

        inflation_factor *= 1 + inflation

        if year in prop_anchor_by_year and not math.isnan(prop_anchor_by_year[year]):
            property_growth = float(prop_anchor_by_year[year])
        else:
            prop_mean = (
                float(city_row["property_growth_mean"])
                + float(market["property_growth"]["inflation_correlation"])
                * (inflation - float(market["inflation"]["long_run_mean"]))
            )
            property_growth = clipped_normal(
                rng,
                prop_mean,
                float(city_row["property_growth_sd"]),
                float(market["property_growth"]["floor"]),
                float(market["property_growth"]["ceiling"]),
            )

        property_value *= 1 + property_growth

        if i > 0:
            rent_growth_mean = (
                float(market["rent_growth"]["alpha_to_inflation"]) * inflation
                + float(city_row["rent_growth_extra_mean"])
            )
            rent_growth = clipped_normal(
                rng,
                rent_growth_mean,
                float(market["rent_growth"]["sd"]),
                float(market["rent_growth"]["floor"]),
                float(market["rent_growth"]["ceiling"]),
            )
            weekly_rent *= 1 + rent_growth
        else:
            rent_growth = 0.0

        vacancy_weeks = clipped_normal(
            rng,
            float(market["vacancy"]["mean_weeks"]),
            float(market["vacancy"]["sd_weeks"]),
            0.0,
            float(market["vacancy"]["max_weeks"]),
        )

        gross_rent = weekly_rent * max(0.0, 52.0 - vacancy_weeks)

        if i < loan_term_years:
            mortgage_payment = annual_payment(balance, interest_rate, years_remaining)
            interest_paid = balance * interest_rate
            principal_paid = min(balance, max(0.0, mortgage_payment - interest_paid))
            balance = max(0.0, balance - principal_paid)
        else:
            mortgage_payment = interest_paid = principal_paid = 0.0

        costs = market["costs"]
        property_management = gross_rent * float(costs["property_management_rate"])
        rates = float(costs["council_rates_start"]) * inflation_factor
        insurance = float(costs["landlord_insurance_start"]) * inflation_factor
        fixed_repairs = float(costs["strata_or_repairs_start"]) * inflation_factor
        maintenance = property_value * float(costs["maintenance_base_rate"])

        if rng.random() < float(costs["maintenance_shock_probability"]):
            maintenance += rng.uniform(float(costs["maintenance_shock_min"]), float(costs["maintenance_shock_max"]))

        land_tax = 0.0
        if bool(scenario["land_tax_enabled"]):
            land_tax = float(city_row["land_tax_start"]) * inflation_factor * ((1 + float(city_row["land_tax_growth_extra"])) ** i)

        depreciation = 0.0
        if bool(scenario["depreciation_enabled"]):
            building_value = purchase_price * float(scenario["building_value_share"])
            depreciation += building_value * float(scenario["capital_works_rate"])
            plant_years = max(1, int(scenario["plant_depreciation_years"]))
            plant_value = purchase_price * 0.08
            if i < plant_years:
                depreciation += plant_value / plant_years

        opex_cash = property_management + rates + insurance + fixed_repairs + maintenance + land_tax
        taxable_rental = gross_rent - opex_cash - interest_paid - depreciation

        rental_tax = 0.0
        if taxable_rental < 0:
            rental_loss = -taxable_rental
            if negative_gearing_allowed(policy_mode, is_new_build, tax):
                tax_refund = rental_loss * float(tax["marginal_tax_rate"])
                carried_added = 0.0
            else:
                tax_refund = 0.0
                carried_added = rental_loss
        else:
            tax_refund = 0.0
            used = min(totals["carried_losses"], taxable_rental)
            totals["carried_losses"] -= used
            carried_added = 0.0
            # Positive net rental income is taxed at the marginal rate after carried losses are used.
            rental_tax = (taxable_rental - used) * float(tax["marginal_tax_rate"])

        totals["carried_losses"] += carried_added
        annual_cashflow = gross_rent + tax_refund - rental_tax - mortgage_payment - opex_cash
        cashflows.append(annual_cashflow)

        totals["rent"] += gross_rent
        totals["mortgage"] += mortgage_payment
        totals["interest"] += interest_paid
        totals["principal"] += principal_paid
        totals["opex"] += opex_cash
        totals["land_tax"] += land_tax
        totals["depreciation"] += depreciation
        totals["tax_refunds"] += tax_refund
        totals["rental_tax"] += rental_tax

        yearly_rows.append({
            "run_id": run_id,
            "scenario": name,
            "year": year,
            "city": city,
            "property_value": property_value,
            "property_growth": property_growth,
            "interest_rate": interest_rate,
            "inflation": inflation,
            "weekly_rent": weekly_rent,
            "gross_rent": gross_rent,
            "loan_balance": balance,
            "mortgage_payment": mortgage_payment,
            "interest_paid": interest_paid,
            "principal_paid": principal_paid,
            "opex_cash": opex_cash,
            "land_tax": land_tax,
            "depreciation": depreciation,
            "taxable_rental": taxable_rental,
            "negative_gearing_refund": tax_refund,
            "rental_income_tax": rental_tax,
            "cashflow_before_sale": annual_cashflow,
            "cumulative_inflation_factor": inflation_factor,
        })

    sale_price = property_value
    selling_cost = sale_price * float(scenario["selling_cost_rate"])
    cgt_before_offset = cgt_tax(policy_mode, sale_price, purchase_price, inflation_factor, tax)

    if policy_mode == "proposed":
        cgt_payable = max(0.0, cgt_before_offset - totals["carried_losses"] * float(tax["proposed_min_cgt_rate"]))
    else:
        cgt_payable = cgt_before_offset

    net_sale_proceeds = sale_price - selling_cost - balance - cgt_payable
    cashflows[-1] += net_sale_proceeds

    cumulative_pre_sale_cashflow = sum(cashflows[1:]) - net_sale_proceeds
    total_cash_contributed = deposit + buy_cost - cumulative_pre_sale_cashflow
    nominal_profit = sum(cashflows)
    real_profit = nominal_profit / inflation_factor
    irr = irr_bisection(cashflows)

    result = {
        "run_id": run_id,
        "scenario": name,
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
        "total_depreciation_deductions": totals["depreciation"],
        "total_negative_gearing_refunds": totals["tax_refunds"],
        "total_rental_income_tax": totals["rental_tax"],
        "carried_forward_losses_end": totals["carried_losses"],
        "selling_cost": selling_cost,
        "cgt_tax_payable": cgt_payable,
        "net_sale_proceeds": net_sale_proceeds,
        "total_cash_contributed": total_cash_contributed,
        "nominal_profit_after_tax": nominal_profit,
        "real_profit_after_tax": real_profit,
        "irr": irr,
        "cumulative_inflation_factor": inflation_factor,
        "real_loss": real_profit < 0,
    }

    return result, yearly_rows
