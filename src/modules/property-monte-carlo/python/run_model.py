#!/usr/bin/env python3
from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np
import pandas as pd

from analysis_outputs import save_excel_report, summarise_property, yearly_percentiles
from alternative_assets import simulate_alternative_assets
from charts import make_charts
from property_model import simulate_property_run
from utils import load_json, load_scenarios


def main() -> None:
    parser = argparse.ArgumentParser(description="Australian property Monte Carlo model v4")
    parser.add_argument("--config", default="config.json", help="Path to config.json")
    parser.add_argument("--input-dir", default=".", help="Directory containing input CSV files")
    parser.add_argument("--runs", type=int, default=None, help="Override run count from config")
    parser.add_argument("--outdir", default=None, help="Override output directory from config")
    parser.add_argument("--no-charts", action="store_true", help="Disable PNG chart generation")
    parser.add_argument("--no-excel", action="store_true", help="Disable XLSX report generation")
    args = parser.parse_args()

    input_dir = Path(args.input_dir)
    cfg = load_json(input_dir / args.config if not Path(args.config).is_absolute() else args.config)

    runs = args.runs or int(cfg["simulation"]["runs"])
    seed = int(cfg["simulation"]["seed"])
    outdir = Path(args.outdir or cfg["simulation"]["output_dir"])
    outdir.mkdir(parents=True, exist_ok=True)

    scenarios = load_scenarios(input_dir / "scenarios.csv")
    city_assumptions = pd.read_csv(input_dir / "city_assumptions.csv").set_index("city")

    rates = pd.read_csv(input_dir / "historical_interest_rates.csv")
    cpi = pd.read_csv(input_dir / "historical_cpi.csv")
    property_growth = pd.read_csv(input_dir / "property_growth_by_city.csv")

    rate_anchor = dict(zip(rates["year"].astype(int), rates["investor_pi_rate"].astype(float)))
    inflation_anchor = dict(zip(cpi["year"].astype(int), cpi["inflation"].astype(float)))

    rng = np.random.default_rng(seed)
    results = []
    yearly = []

    print(f"Running {runs:,} simulations per scenario...")
    for _, scenario in scenarios.iterrows():
        city = scenario["city"]
        if city not in city_assumptions.index:
            raise ValueError(f"City '{city}' not found in city_assumptions.csv")

        city_row = city_assumptions.loc[city]
        for run_id in range(runs):
            result, rows = simulate_property_run(
                scenario=scenario,
                city_row=city_row,
                rate_anchor=rate_anchor,
                inflation_anchor=inflation_anchor,
                property_growth_table=property_growth,
                cfg=cfg,
                rng=rng,
                run_id=run_id,
            )
            results.append(result)
            yearly.extend(rows)

    results_df = pd.DataFrame(results)
    yearly_df = pd.DataFrame(yearly)
    summary_df = summarise_property(results_df)
    yearly_p_df = yearly_percentiles(yearly_df)

    alt_results, alt_summary = simulate_alternative_assets(
        property_results=results_df,
        assets_path=input_dir / "alternative_assets.csv",
        seed=seed,
    )

    results_df.to_csv(outdir / "detailed_results.csv", index=False)
    yearly_df.to_csv(outdir / "yearly_paths_all_runs.csv", index=False)
    summary_df.to_csv(outdir / "summary.csv", index=False)
    yearly_p_df.to_csv(outdir / "yearly_percentiles.csv", index=False)

    if not alt_results.empty:
        alt_results.to_csv(outdir / "alternative_asset_results.csv", index=False)
        alt_summary.to_csv(outdir / "alternative_asset_summary.csv", index=False)

    if bool(cfg["simulation"].get("make_charts", True)) and not args.no_charts:
        make_charts(results_df, yearly_p_df, alt_results, outdir)

    if bool(cfg["simulation"].get("make_excel", True)) and not args.no_excel:
        save_excel_report(outdir, summary_df, results_df, yearly_p_df, alt_summary)

    cols = [
        "scenario",
        "sale_price_p50",
        "total_rent_received_p50",
        "total_interest_paid_p50",
        "total_negative_gearing_refunds_p50",
        "total_cash_contributed_p50",
        "real_profit_after_tax_p50",
        "irr_p50",
        "prob_real_loss",
    ]
    with pd.option_context("display.max_columns", None, "display.width", 240):
        print(summary_df[cols].to_string(index=False))

    print(f"\nSaved outputs to: {outdir.resolve()}")


if __name__ == "__main__":
    main()
