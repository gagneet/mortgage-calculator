from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd


def simulate_alternative_assets(property_results: pd.DataFrame, assets_path: str | Path, seed: int) -> tuple[pd.DataFrame, pd.DataFrame]:
    path = Path(assets_path)
    if not path.exists():
        return pd.DataFrame(), pd.DataFrame()

    assets = pd.read_csv(path)
    rng = np.random.default_rng(seed + 999)
    rows = []

    for _, prop in property_results.iterrows():
        years = int(prop["sale_year"] - prop["purchase_year"])
        if years <= 0:
            continue

        total_contrib = max(0.0, float(prop["total_cash_contributed"]))
        annual_contrib = total_contrib / years

        for _, asset in assets.iterrows():
            value = 0.0
            for _year in range(years):
                value += annual_contrib
                annual_return = rng.normal(float(asset["nominal_return_mean"]), float(asset["nominal_return_sd"]))
                annual_return = float(np.clip(annual_return, -0.50, 0.50))
                value *= 1 + annual_return

            gain = max(0.0, value - total_contrib)
            taxable_gain = gain * (1 - float(asset["cgt_discount"]))
            tax = taxable_gain * float(asset["tax_rate_on_income"])
            after_tax = value - tax
            real_after_tax_value = after_tax / float(prop["cumulative_inflation_factor"])

            rows.append({
                "run_id": prop["run_id"],
                "property_scenario": prop["scenario"],
                "asset": asset["asset"],
                "same_cash_contributed": total_contrib,
                "asset_nominal_after_tax_value": after_tax,
                "asset_real_after_tax_value": real_after_tax_value,
                "property_real_profit_after_tax": prop["real_profit_after_tax"],
            })

    results = pd.DataFrame(rows)
    if results.empty:
        return results, pd.DataFrame()

    summary = results.groupby(["property_scenario", "asset"]).agg(
        same_cash_contributed_p50=("same_cash_contributed", "median"),
        asset_real_after_tax_value_p10=("asset_real_after_tax_value", lambda s: s.quantile(0.10)),
        asset_real_after_tax_value_p50=("asset_real_after_tax_value", lambda s: s.quantile(0.50)),
        asset_real_after_tax_value_p90=("asset_real_after_tax_value", lambda s: s.quantile(0.90)),
    ).reset_index()

    return results, summary
