from __future__ import annotations

from pathlib import Path

import pandas as pd

try:
    import matplotlib.pyplot as plt
except Exception:
    plt = None


def make_charts(results: pd.DataFrame, yearly_p: pd.DataFrame, alt_results: pd.DataFrame, outdir: Path) -> None:
    if plt is None:
        print("matplotlib not available; skipping charts")
        return

    outdir.mkdir(parents=True, exist_ok=True)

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
        safe = str(scenario).replace("/", "_").replace(" ", "_")
        for metric, title in [
            ("property_value", "Property value fan chart"),
            ("weekly_rent", "Weekly rent fan chart"),
            ("cashflow_before_sale", "Annual cashflow before sale fan chart"),
        ]:
            fig = plt.figure(figsize=(10, 6))
            years = g["year"].values
            plt.fill_between(years, g[f"{metric}_p10"].values, g[f"{metric}_p90"].values, alpha=0.25, label="P10-P90")
            plt.plot(years, g[f"{metric}_p50"].values, label="Median")
            plt.title(f"{title}: {scenario}")
            plt.xlabel("Year")
            plt.ylabel(metric)
            plt.legend()
            plt.tight_layout()
            fig.savefig(outdir / f"{safe}_{metric}_fan.png", dpi=160)
            plt.close(fig)

    if alt_results is not None and not alt_results.empty:
        fig = plt.figure(figsize=(10, 6))
        for asset, g in alt_results.groupby("asset"):
            plt.hist(g["asset_real_after_tax_value"].dropna(), bins=60, alpha=0.45, label=asset)
        plt.title("Alternative assets: real after-tax ending value")
        plt.xlabel("real_after_tax_value")
        plt.ylabel("Simulation count")
        plt.legend()
        plt.tight_layout()
        fig.savefig(outdir / "alternative_assets_real_after_tax_histogram.png", dpi=160)
        plt.close(fig)
