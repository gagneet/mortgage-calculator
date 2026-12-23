# @featuretrace:property-analysis — request validation, in cents
# Layer: model
# Data flow: JSON body -> AnalysisRequest -> analyse_property()
# Related: backend/app/routes/property.py
"""Request models. Every money field is an integer number of cents and is named *_cents."""
from datetime import date
from typing import Annotated, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

Cents = Annotated[int, Field(ge=0, le=100_000_000_000)]  # up to $1 billion
Rate = Annotated[float, Field(ge=0, lt=1, allow_inf_nan=False)]
Growth = Annotated[float, Field(ge=-0.2, le=0.2, allow_inf_nan=False)]


class Strict(BaseModel):
    """Base model that rejects unknown fields and refuses to guess."""

    model_config = ConfigDict(extra="forbid")  # an old dollar field name fails loudly


class RateChange(Strict):
    """A new annual rate from a given loan month; repayments are reset at that month."""

    month: int = Field(gt=1, le=600, description="Loan month the new rate starts")
    rate: Rate


class Property(Strict):
    """What is being bought. The land value drives the land tax estimate only."""

    dwelling: Literal["house", "townhouse", "villa", "apartment", "unit"]
    state: Literal["ACT", "NSW", "NT", "QLD", "SA", "TAS", "VIC", "WA"]
    price_cents: Annotated[Cents, Field(gt=0)]
    land_value_cents: Optional[Cents] = Field(None, description="Defaults to a typical share of the price")
    growth_rate: Growth = 0.03


class Loan(Strict):
    """Loan terms. Extras are paid on top of the required repayment."""

    amount_cents: Cents
    annual_rate: Rate
    term_months: int = Field(gt=0, le=600)
    start_date: date = Field(default_factory=date.today, le=date(2200, 1, 1))
    fees_cents: Cents = 0
    lmi_cents: Cents = Field(0, description="Lenders mortgage insurance. Add it to the loan too if it is borrowed")
    bank_fee_monthly_cents: Cents = 0
    extra_monthly_cents: Cents = 0
    rate_changes: list[RateChange] = Field(default_factory=list, max_length=50)


class Income(Strict):
    """Rent before vacancies and the manager's share of what is collected."""

    weekly_rent_cents: Cents
    vacancy_weeks: float = Field(2, ge=0, le=52, allow_inf_nan=False)
    management_rate: Rate = 0.07
    growth_rate: Growth = 0.03


class AnnualCosts(Strict):
    """Yearly holding costs in cents, all required so that none is left out by accident."""

    strata_cents: Cents
    council_rates_cents: Cents
    water_sewerage_cents: Cents
    insurance_cents: Cents
    maintenance_cents: Cents


class LandTax(Strict):
    """Whether land tax is charged, and the amount if the owner knows it."""

    applies: bool = True
    annual_cents: Optional[Cents] = Field(None, description="From the owner's notice; estimated when missing")


class Purchase(Strict):
    """What it costs to buy on top of the price, and the facts that decide which tax rules apply."""

    stamp_duty_cents: Optional[Cents] = Field(None, description="Estimated from the state's investor scale when missing")
    legal_cents: Cents = 0
    inspection_cents: Cents = 0
    registration_cents: Cents = 0
    furnishings_cents: Cents = 0
    rebate_cents: Cents = Field(0, description="Cash back from the builder or seller")
    contract_date: Optional[date] = Field(None, ge=date(1980, 1, 1), le=date(2200, 1, 1), description="Defaults to the loan start")
    new_build: bool = Field(False, description="A newly built home that adds to supply, bought by its first owner")


class Tax(Strict):
    """The owner's other income, and what a quantity surveyor's report says can be depreciated."""

    other_income_cents: Cents = Field(0, description="Taxable income before this property")
    construction_cost_cents: Cents = Field(0, description="Original building cost, claimed at 2.5% a year for 40 years")
    building_age_years: int = Field(0, ge=0, le=200)
    fixtures_cents: Cents = Field(0, description="New fixtures in the price. Ignored unless it is a new build")
    asset_life_years: float = Field(10, ge=1, le=40, allow_inf_nan=False)
    diminishing: bool = True


class Sale(Strict):
    """Selling costs, inflation and the savings rate the investment is compared with."""

    selling_rate: Rate = 0.025
    selling_fixed_cents: Cents = 0
    inflation_rate: Annotated[float, Field(ge=0, le=0.2, allow_inf_nan=False)] = 0.025
    savings_rate: Annotated[float, Field(ge=0, le=0.2, allow_inf_nan=False)] = 0.04


class AnalysisRequest(Strict):
    """Everything one analysis needs. Missing costs fall back to the dwelling's typical ones."""

    property: Property
    loan: Loan
    income: Income
    annual_costs: Optional[AnnualCosts] = Field(None, description="Defaults to typical costs for the dwelling")
    land_tax: LandTax = Field(default_factory=LandTax)
    cost_growth_rate: Growth = 0.03
    purchase: Purchase = Field(default_factory=Purchase)
    tax: Tax = Field(default_factory=Tax)
    sale: Sale = Field(default_factory=Sale)
