from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd


def load_json(path: str | Path) -> dict[str, Any]:
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def boolish(value: object) -> bool:
    return str(value).strip().lower() in {"1", "true", "yes", "y"}


def clipped_normal(rng: np.random.Generator, mean: float, sd: float, lo: float, hi: float) -> float:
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
    if abs(annual_rate) < 1e-9:
        return principal / years_remaining
    r = annual_rate
    n = years_remaining
    return principal * (r * (1 + r) ** n) / ((1 + r) ** n - 1)


def irr_bisection(cashflows: list[float], lo: float = -0.95, hi: float = 1.5) -> float:
    def npv(rate: float) -> float:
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


def load_scenarios(path: str | Path) -> pd.DataFrame:
    df = pd.read_csv(path)
    for col in ["is_new_build", "land_tax_enabled", "depreciation_enabled"]:
        if col in df.columns:
            df[col] = df[col].map(boolish)
    return df
