# @featuretrace:property-analysis — the options, analyse, reconcile, export and compare endpoints
# Layer: router
# Data flow: page -> analyse_property() -> value_path(), analyse(), after_tax()
# Related: backend/app/models/property.py, backend/app/calculations/property.py, frontend/lib/api.ts
"""The calculator's public endpoints. Nothing is stored, so none of them needs a signed-in user."""
from datetime import date, datetime
from zoneinfo import ZoneInfo

from fastapi import APIRouter
from fastapi.responses import Response

from app.calculations.export import workbook
from app.calculations.ledger import tax_year
from app.calculations.loan import amortise, due_dates, month_before
from app.calculations.property import DWELLINGS, LAND_TAX, analyse, land_tax_cents, standard_costs
from app.calculations.refinance import compare
from app.calculations.reality import reality
from app.calculations.reference import reference_data
from app.calculations.returns import after_tax
from app.calculations.tax import STAMP_DUTY, stamp_duty_cents
from app.calculations.tracker import reconcile
from app.calculations.value import value_path
from app.models.property import AnalysisRequest, CompareRequest, CostLine, Loan

router = APIRouter(prefix="/api/property", tags=["property"])


def _today() -> date:
    """Today for a caller who doesn't say. The server's clock is UTC, which is yesterday until late morning in Australia."""
    return datetime.now(ZoneInfo("Australia/Sydney")).date()


@router.get("/options")
def options() -> dict:
    """Dwelling types with their typical annual costs, and states with their land tax and duty basis."""
    return {
        "dwellings": [{"id": key, **dwelling} for key, dwelling in DWELLINGS.items()],
        "states": [
            {"id": key, "label": s["label"], "land_tax_period": s["period"], "land_tax_source": s["source"],
             "land_tax_first_year": s["first_year"],
             "duty_period": STAMP_DUTY[key]["period"], "duty_source": STAMP_DUTY[key]["source"]}
            for key, s in LAND_TAX.items()
        ],
        "reference": reference_data(),
    }


@router.post("/analyse")
def analyse_property(request: AnalysisRequest) -> dict:
    """Analyse one property. It computes from the request alone, and reads and writes no stored data."""
    prop, income, bought = request.property, request.income, request.purchase
    dwelling = DWELLINGS[prop.dwelling]
    settled = request.settled
    land_value, entitlement = prop.land_value_cents, prop.unit_entitlement or 1.0
    if prop.block_value_cents is not None:
        land_value = prop.block_value_cents
    elif land_value is None:
        land_value = round(prop.price_cents * dwelling["land_share"])
    if request.cost_lines is not None:
        lines = [line.model_dump() for line in request.cost_lines]
    else:
        lines = standard_costs(request.annual_costs.model_dump() if request.annual_costs else dwelling["annual_costs"])

    def values(growth_rate: float):
        return value_path(
            prop.price_cents, settled, [v.model_dump() for v in prop.valuations], growth_rate,
            {year: rate + growth_rate - prop.growth_rate for year, rate in prop.growth_by_year.items()})

    value_on = values(prop.growth_rate)
    loans = [part.model_dump() | {"borrowed_cents": part.borrowed_cents, "daily": part.daily} for part in request.parts]
    result, ledger = analyse(
        state=prop.state,
        price_cents=prop.price_cents,
        land_value_cents=land_value,
        entitlement=entitlement,
        land_growth_rate=prop.growth_rate,
        value_on=value_on,
        loans=loans,
        settled=settled,
        rented_from=bought.first_rented_date or settled,
        as_of=request.as_of or _today(),
        rents=[{"weekly_cents": income.weekly_rent_cents, "actuals": income.actuals, "forecast": income.forecast,
                "changes": [c.model_dump() for c in income.rent_changes], "first_payment": income.first_payment_date}, *(r.model_dump() for r in income.other_rents)],
        rent_paid=income.paid,
        vacancy_weeks=income.vacancy_weeks,
        management_rate=income.management_rate,
        management_changes=[c.model_dump() for c in income.management_changes],
        management_actuals=income.management_actuals,
        management_forecast=income.management_forecast,
        letting_fee_weeks=income.letting_fee_weeks,
        renewal_fee_weeks=income.renewal_fee_weeks,
        new_tenant_every_years=income.new_tenant_every_years,
        rent_growth_rate=income.growth_rate,
        cost_lines=lines,
        land_tax_applies=request.land_tax.applies,
        land_tax_override_cents=request.land_tax.annual_cents,
        land_tax_actuals=request.land_tax.actuals,
        land_tax_forecast=request.land_tax.forecast,
        interest_method=request.tax.interest_method,
        cost_growth_rate=request.cost_growth_rate,
    )
    result["land_tax_estimate_cents"] = land_tax_cents(prop.state, land_value, entitlement, result["as_of"]["tax_year"], request.cost_growth_rate)
    result["land_value_cents"] = land_value

    duty_estimate = stamp_duty_cents(prop.state, prop.price_cents)
    result["stamp_duty_estimate_cents"] = duty_estimate
    tax = request.tax.model_dump(exclude={"interest_method"})
    alone = {"share": 1.0, "other_income_cents": tax.pop("other_income_cents"), "tax_rate": tax.pop("tax_rate"), "schedule": []}
    result |= after_tax(
        ledger=ledger,
        value_on=value_on,
        start=settled,
        price_cents=prop.price_cents,
        loan_cents=sum(part.amount_cents for part in request.parts),
        loan_fees_cents=sum(part.fees_cents for part in request.parts),
        lmi_cents=sum(part.lmi_cents for part in request.parts),
        lmi_borrowed_cents=sum(part.borrowed_cents - part.amount_cents for part in request.parts),
        offset_cents=sum(part.offset_cents for part in request.parts),
        duty_cents=duty_estimate if bought.stamp_duty_cents is None else bought.stamp_duty_cents,
        # ACT land is held on a 99-year Crown lease, so the ATO treats this duty as a lease document expense.
        duty_is_deductible=prop.state == "ACT",
        contract_date=bought.contract_date or settled,
        **bought.model_dump(exclude={"stamp_duty_cents", "contract_date", "settlement_date", "first_rented_date"}),
        owners=tax.pop("owners") or [alone],
        **tax,
        **request.sale.model_dump(),
    )
    result["reality"] = reality(request, result, [CostLine(**({"label": line["id"].replace("_", " ").capitalize()} | line)) for line in lines], land_value, request.as_of or _today())
    if prop.growth_range:
        low, high = (values(max(-0.95, prop.growth_rate + step)) for step in (-prop.growth_range, prop.growth_range))
        for row in result["tax_years"]:
            day = date.fromisoformat(row["date"])
            row["value_low_cents"], row["value_high_cents"] = round(low(day)), round(high(day))
    return result


@router.post("/reconcile")
def reconcile_statement(loan: Loan) -> dict:
    """Check the loan's bank statement rows against daily interest and the required repayments."""
    if not loan.statement:
        return {"rows": [], "balance_cents": loan.borrowed_cents, "principal_cents": 0, "interest_cents": 0,
                "annual_rate": loan.annual_rate, "ignored_redraws": [], "ahead_cents": 0, "interest_years": []}
    said = loan.statement
    known_rates = sorted((c.date, c.rate) for c in loan.rate_changes if c.date and c.date <= said.opened)
    result = reconcile(said.opening_cents, said.opened, known_rates[-1][1] if known_rates else loan.annual_rate,
                       [r.model_dump() for r in said.rows], due_dates(loan.start_date, loan.term_months))
    # Ahead of the bank's minimum: what would be owed if only the required repayments had been made.
    changes = [c.model_dump() for c in loan.rate_changes]
    told = [{"date": r.date, "rate": r.rate} for r in said.rows if r.type == "rate_change"]
    planned = amortise(
        loan.borrowed_cents, loan.annual_rate, loan.term_months, loan.start_date, [c for c in changes if c not in told] + told,
        interest_only_months=loan.interest_only_months, interest_basis="daily" if loan.daily else "monthly", funded=month_before(loan.start_date))
    last = max([said.opened, *(r.date for r in said.rows)]).isoformat()
    owed = next((row["closing_cents"] for row in reversed(planned) if row["date"] <= last), loan.borrowed_cents)
    charged: dict[int, int] = {}
    for row in result["rows"]:
        if row["type"] == "interest":
            charged[tax_year(row["date"])] = charged.get(tax_year(row["date"]), 0) + row["amount_cents"]
    return result | {"ahead_cents": owed - result["balance_cents"], "interest_years": [
        {"tax_year": year, "charged_cents": charged.get(year, 0), "bank_cents": loan.bank_interest.get(year)} for year in sorted({*charged, *loan.bank_interest})]}


@router.post("/export", response_class=Response)
def export_workbook(request: AnalysisRequest) -> Response:
    """The same analysis as an Excel file."""
    return Response(
        workbook(request.model_dump(mode="json"), analyse_property(request)),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="property-analysis.xlsx"'},
    )


@router.post("/compare-loans")
def compare_loans(request: CompareRequest) -> list[dict]:
    """The current loan beside other offers, with switching costs."""
    return compare(
        request.balance_cents, request.months_left, request.current.model_dump(), [o.model_dump() for o in request.offers],
        sum(request.switching.model_dump().values()), _today())
