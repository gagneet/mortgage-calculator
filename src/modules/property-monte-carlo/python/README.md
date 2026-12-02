# Australian Property Monte Carlo v4 (Python reference)

This is the reference implementation for the JS module one level up (see `../README.md`). `legacy/` holds the earlier single-file v2 and v3 scripts. `make_golden.py` writes the parity fixture the JS tests check against.

This is a cleaner, modular version of the investment-property Monte Carlo model.

## Install

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

## Run

Fast test:

```bash
python run_model.py --runs 1000 --input-dir . --outdir outputs_v4_test --no-charts
```

Full run:

```bash
python run_model.py --runs 50000 --input-dir . --outdir outputs_v4
```

## Main files

- `run_model.py` - entry point
- `property_model.py` - mortgage, rent, CGT, negative gearing, depreciation, land tax
- `alternative_assets.py` - ETF / cash / super comparison using same cash contributed
- `analysis_outputs.py` - summaries and Excel report
- `charts.py` - fan charts and histograms
- `utils.py` - helper functions
- `config.json` - stochastic assumptions and tax settings
- `scenarios.csv` - property scenarios
- `historical_interest_rates.csv` - historical mortgage rate anchors
- `historical_cpi.csv` - inflation anchors
- `property_growth_by_city.csv` - city-specific property growth anchors
- `city_assumptions.csv` - future city assumptions
- `alternative_assets.csv` - benchmark ETF / cash / super assumptions

## Outputs

The script writes:

- `summary.csv`
- `detailed_results.csv`
- `yearly_percentiles.csv`
- `yearly_paths_all_runs.csv`
- `alternative_asset_summary.csv`
- `alternative_asset_results.csv`
- `monte_carlo_report.xlsx`
- PNG charts if chart generation is enabled

## Important

The included historical data is runnable placeholder data. For a final-quality model, replace the historical CSVs with exact RBA, ABS, CoreLogic, PropTrack, or ABS residential property index data.

This is not financial or tax advice.
