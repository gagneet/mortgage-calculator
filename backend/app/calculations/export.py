# @featuretrace:property-analysis — the analysis as an Excel file
# Layer: domain
# Data flow: POST /api/property/export -> workbook() -> .xlsx bytes
# Related: backend/app/routes/property.py, backend/tests/test_reports.py
"""Excel export. Amounts are dollars as numbers, rates are decimals and dates are ISO text."""
import re
from io import BytesIO

ILLEGAL_CHARACTERS_RE = re.compile(r"[\000-\010\013\014\016-\037]")  # the ones openpyxl refuses
STARTS_A_FORMULA = ("=", "+", "-", "@", "\t", "\r")


def _cell(name: str, value):
    """A cell's value: cents become dollars, and text that Excel would run as a formula is quoted."""
    if name.endswith("_cents") and isinstance(value, (int, float)):
        return value / 100
    if isinstance(value, str):
        value = ILLEGAL_CHARACTERS_RE.sub("", value)  # openpyxl refuses control characters
        if value.startswith(STARTS_A_FORMULA):
            return "'" + value
    return value


def _flat(prefix: str, item) -> list[tuple[str, object]]:
    """Nested values as (dotted name, value) pairs."""
    if isinstance(item, dict):
        return [pair for key, value in item.items() for pair in _flat(f"{prefix}.{key}" if prefix else str(key), value)]
    if isinstance(item, list):
        return [pair for index, value in enumerate(item, 1) for pair in _flat(f"{prefix}.{index}", value)]
    return [(prefix, item)]


def _title(name: str) -> str:
    return name.removesuffix("_cents").replace("_", " ").replace(".", ": ").capitalize()


def workbook(inputs: dict, result: dict) -> bytes:
    """Build the file: inputs, yearly, tax, selling and repayment sheets."""
    from openpyxl import Workbook  # here, so the API starts without loading it

    book = Workbook()
    sheet = book.active
    sheet.title = "Inputs"
    sheet.append(["Input", "Value"])
    for name, value in _flat("", inputs):
        if value is not None:
            sheet.append([_cell("", _title(name)), _cell(name, value)])

    def table(title: str, rows: list[dict]) -> None:
        page = book.create_sheet(title)
        names = list(dict.fromkeys(name for row in rows for name in row))
        page.append([_title(name) for name in names])
        for row in rows:
            page.append([_cell(name, row.get(name)) for name in names])
        page.freeze_panes = "B2"

    years = result["tax_years"]
    main = ("tax_year", "months", "rent_cents", "total_costs_cents", "interest_cents", "principal_cents", "lump_sum_cents", "tax_cents",
            "after_tax_cents", "cumulative_cents", "annual_rate", "loan_balance_cents", "property_value_cents", "date")
    table("Yearly", [{name: y[name] for name in main} | {f"cost_{name}" if name in main else name: cents for name, cents in y["costs"].items()} for y in years])  # a cost the user named "Interest" keeps its own column
    table("Tax", [{"tax_year": y["tax_year"], "rent_cents": y["rent_cents"]} | y["deductions"] | {
        name: y[name] for name in ("taxable_cents", "tax_cents", "waiting_losses_cents")} for y in years])
    table("Selling", [{"tax_year": y["tax_year"], "interest_so_far_cents": y["interest_so_far_cents"]} | y["sale"] for y in years])
    months = result["months"]
    columns = [name for name, values in months.items() if isinstance(values, list)]
    table("Repayments", [dict(zip(columns, row, strict=True)) for row in zip(*(months[name] for name in columns), strict=True)])

    out = BytesIO()
    book.save(out)
    return out.getvalue()
