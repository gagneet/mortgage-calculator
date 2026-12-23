# @featuretrace:property-analysis — GET /api/property/options and POST /api/property/analyse
# Layer: router
# Data flow: page -> analyse_property() -> analyse()
# Related: backend/app/models/property.py, backend/app/calculations/property.py, frontend/lib/api.ts
"""The calculator's two public endpoints. Nothing is stored, so neither needs a signed-in user."""
from fastapi import APIRouter

from app.calculations.property import DWELLINGS, LAND_TAX, analyse, land_tax_cents
from app.models.property import AnalysisRequest

router = APIRouter(prefix="/api/property", tags=["property"])


@router.get("/options")
def options() -> dict:
    """Dwelling types with their typical annual costs, and states with their land tax basis."""
    return {
        "dwellings": [{"id": key, **dwelling} for key, dwelling in DWELLINGS.items()],
        "states": [
            {"id": key, "label": s["label"], "land_tax_period": s["period"], "land_tax_source": s["source"]}
            for key, s in LAND_TAX.items()
        ],
    }


@router.post("/analyse")
def analyse_property(request: AnalysisRequest) -> dict:
    """Analyse one property. It computes from the request alone, and reads and writes no stored data."""
    prop, loan, income = request.property, request.loan, request.income
    dwelling = DWELLINGS[prop.dwelling]
    land_value = prop.land_value_cents
    if land_value is None:
        land_value = round(prop.price_cents * dwelling["land_share"])
    costs = request.annual_costs.model_dump() if request.annual_costs else dwelling["annual_costs"]

    result = analyse(
        state=prop.state,
        price_cents=prop.price_cents,
        land_value_cents=land_value,
        growth_rate=prop.growth_rate,
        loan_cents=loan.amount_cents,
        annual_rate=loan.annual_rate,
        term_months=loan.term_months,
        start=loan.start_date,
        loan_fees_cents=loan.fees_cents,
        extra_monthly_cents=loan.extra_monthly_cents,
        rate_changes=[c.model_dump() for c in loan.rate_changes],
        weekly_rent_cents=income.weekly_rent_cents,
        vacancy_weeks=income.vacancy_weeks,
        management_rate=income.management_rate,
        rent_growth_rate=income.growth_rate,
        annual_costs=costs,
        land_tax_applies=request.land_tax.applies,
        land_tax_override_cents=request.land_tax.annual_cents,
        cost_growth_rate=request.cost_growth_rate,
    )
    result["land_tax_estimate_cents"] = land_tax_cents(prop.state, land_value)
    result["land_value_cents"] = land_value
    return result
