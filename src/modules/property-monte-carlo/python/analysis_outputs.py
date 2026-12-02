from __future__ import annotations

from pathlib import Path

import pandas as pd


def summarise_property(results: pd.DataFrame) -> pd.DataFrame:
    metrics = [
        "sale_price",
        "total_rent_received",
        "total_mortgage_payments",
        "total_interest_paid",
        "total_opex_cash",
        "total_land_tax",
        "total_depreciation_deductions",
        "total_negative_gearing_refunds",
        "cgt_tax_payable",
        "total_cash_contributed",
        "nominal_profit_after_tax",
        "real_profit_after_tax",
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

        irr = g["irr"].dropna()  # NaN IRR (no sign change) is excluded, not counted as "not below 3%"
        row["prob_real_loss"] = float((g["real_profit_after_tax"] < 0).mean())
        row["prob_irr_below_3pct"] = float((irr < 0.03).mean())
        row["prob_irr_above_7pct"] = float((irr > 0.07).mean())
        rows.append(row)

    return pd.DataFrame(rows)


def yearly_percentiles(yearly: pd.DataFrame) -> pd.DataFrame:
    metrics = [
        "property_value",
        "weekly_rent",
        "interest_rate",
        "inflation",
        "loan_balance",
        "cashflow_before_sale",
    ]
    rows = []
    for (scenario, year), g in yearly.groupby(["scenario", "year"]):
        row = {"scenario": scenario, "year": year}
        for m in metrics:
            row[f"{m}_p10"] = g[m].quantile(0.10)
            row[f"{m}_p50"] = g[m].quantile(0.50)
            row[f"{m}_p90"] = g[m].quantile(0.90)
        rows.append(row)
    return pd.DataFrame(rows)


def save_excel_report(outdir: Path, summary: pd.DataFrame, detailed: pd.DataFrame, yearly_p: pd.DataFrame, alt_summary: pd.DataFrame) -> None:
    path = outdir / "monte_carlo_report.xlsx"
    with pd.ExcelWriter(path, engine="openpyxl") as writer:
        summary.to_excel(writer, sheet_name="Property Summary", index=False)
        detailed.head(50000).to_excel(writer, sheet_name="Detailed Results Sample", index=False)
        yearly_p.to_excel(writer, sheet_name="Yearly Percentiles", index=False)
        if not alt_summary.empty:
            alt_summary.to_excel(writer, sheet_name="Alternative Assets", index=False)
