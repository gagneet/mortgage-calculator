"""Request models. Every money field is an integer number of cents and is named *_cents."""
from datetime import date
from typing import Annotated, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

Cents = Annotated[int, Field(ge=0, le=100_000_000_000)]  # up to $1 billion
Rate = Annotated[float, Field(ge=0, lt=1, allow_inf_nan=False)]
Growth = Annotated[float, Field(ge=-0.2, le=0.2, allow_inf_nan=False)]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")  # an old dollar field name fails loudly


class RateChange(Strict):
    month: int = Field(gt=1, le=600, description="Loan month the new rate starts")
    rate: Rate


class Property(Strict):
    dwelling: Literal["house", "townhouse", "villa", "apartment", "unit"]
    state: Literal["ACT", "NSW", "NT", "QLD", "SA", "TAS", "VIC", "WA"]
    price_cents: Annotated[Cents, Field(gt=0)]
    land_value_cents: Optional[Cents] = Field(None, description="Defaults to a typical share of the price")
    growth_rate: Growth = 0.03


class Loan(Strict):
    amount_cents: Cents
    annual_rate: Rate
    term_months: int = Field(gt=0, le=600)
    start_date: date = Field(default_factory=date.today, le=date(2200, 1, 1))
    fees_cents: Cents = 0
    extra_monthly_cents: Cents = 0
    rate_changes: list[RateChange] = Field(default_factory=list, max_length=50)


class Income(Strict):
    weekly_rent_cents: Cents
    vacancy_weeks: float = Field(2, ge=0, le=52, allow_inf_nan=False)
    management_rate: Rate = 0.07
    growth_rate: Growth = 0.03


class AnnualCosts(Strict):
    strata_cents: Cents
    council_rates_cents: Cents
    water_sewerage_cents: Cents
    insurance_cents: Cents
    maintenance_cents: Cents


class LandTax(Strict):
    applies: bool = True
    annual_cents: Optional[Cents] = Field(None, description="From the owner's notice; estimated when missing")


class AnalysisRequest(Strict):
    property: Property
    loan: Loan
    income: Income
    annual_costs: Optional[AnnualCosts] = Field(None, description="Defaults to typical costs for the dwelling")
    land_tax: LandTax = Field(default_factory=LandTax)
    cost_growth_rate: Growth = 0.03
