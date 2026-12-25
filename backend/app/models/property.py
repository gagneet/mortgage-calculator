# @featuretrace:property-analysis — request validation, in cents
# Layer: model
# Data flow: JSON body -> AnalysisRequest -> analyse_property()
# Related: backend/app/routes/property.py
"""Request models. Every money field is an integer number of cents and is named *_cents."""
from datetime import date
from datetime import date as Date  # for models with a field called date
from typing import Annotated, Literal, Optional, Self

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.calculations.ledger import tax_year
from app.calculations.loan import due_dates, month_before, month_of

Cents = Annotated[int, Field(ge=0, le=100_000_000_000)]  # up to $1 billion
Adjustment = Annotated[int, Field(ge=-100_000_000, le=100_000_000_000)]  # negative when it is in the buyer's favour
Rate = Annotated[float, Field(ge=0, lt=1, allow_inf_nan=False)]
TaxYear = Annotated[int, Field(ge=1980, le=2300)]
TaxRate = Annotated[float, Field(ge=0, le=0.6, allow_inf_nan=False)]
Growth = Annotated[float, Field(ge=-0.2, le=0.2, allow_inf_nan=False)]
Forecast = Literal["actual", "planned", "actual_unfinished"]  # what later years follow: the latest whole year, the plan, or any latest year


class Strict(BaseModel):
    """Base model that rejects unknown fields and refuses to guess."""

    model_config = ConfigDict(extra="forbid")  # an old dollar field name fails loudly


class Event(Strict):
    """Something that happens during the loan, on a date or in a loan month."""

    month: Optional[int] = Field(None, ge=1, le=600)
    date: Optional[Date] = Field(None, ge=Date(1980, 1, 1), le=Date(2250, 1, 1))

    @model_validator(mode="after")
    def one_of_month_and_date(self) -> Self:
        """Exactly one of the two says when it happens."""
        if (self.month is None) == (self.date is None):
            raise ValueError("Give either a date or a loan month")
        return self


class RateChange(Event):
    """A new annual rate. Repayments are reset at the first repayment on or after it."""

    month: Optional[int] = Field(None, gt=1, le=600, description="Loan month the new rate starts")
    rate: Rate


class LumpSum(Event):
    """A one-off payment, or a redraw when negative."""

    amount_cents: int = Field(ge=-100_000_000_000, le=100_000_000_000)


class Minimum(Strict):
    """The minimum repayment the lender has told the owner, from its first due date."""

    date: Date = Field(ge=Date(1980, 1, 1), le=Date(2250, 1, 1))
    amount_cents: Annotated[Cents, Field(gt=0)]


class PayChange(Strict):
    """What the owner chooses to pay each month from a day. The minimum is paid when that is more."""

    date: Date = Field(ge=Date(1980, 1, 1), le=Date(2250, 1, 1))
    amount_cents: Cents


class StatementRow(Strict):
    """One line of the bank's loan statement. The type says whether it adds to the balance."""

    date: Date = Field(ge=Date(1980, 1, 1), le=Date(2250, 1, 1))
    type: Literal["interest", "repayment", "extra", "redraw", "dishonour", "fee", "rate_change"]
    amount_cents: Cents = 0
    rate: Optional[Rate] = None
    balance_cents: Optional[Cents] = Field(None, description="The balance the bank shows after this line")

    @model_validator(mode="after")
    def rate_only_on_rate_changes(self) -> Self:
        """A rate change needs its rate, and nothing else has one."""
        if (self.type == "rate_change") != (self.rate is not None):
            raise ValueError("Only a rate change has a rate, and it must have one")
        return self


class Statement(Strict):
    """What has really happened to the loan. The projection starts from its last balance."""

    opened: Date = Field(ge=Date(1980, 1, 1), le=Date(2250, 1, 1), description="The day the opening balance was right")
    opening_cents: Cents
    rows: list[StatementRow] = Field(default_factory=list, max_length=3000)

    @model_validator(mode="after")
    def rows_after_opening(self) -> Self:
        """A row before the opening balance would be counted twice."""
        if any(row.date < self.opened for row in self.rows):
            raise ValueError("A statement row is dated before the opening balance")
        return self


class Property(Strict):
    """What is being bought. The land value drives the land tax estimate only."""

    dwelling: Literal["house", "townhouse", "villa", "apartment", "unit"]
    state: Literal["ACT", "NSW", "NT", "QLD", "SA", "TAS", "VIC", "WA"]
    price_cents: Annotated[Cents, Field(gt=0)]
    land_value_cents: Optional[Cents] = Field(None, description="Defaults to a typical share of the price")
    block_value_cents: Optional[Cents] = Field(None, description="ACT units: average unimproved value of the whole block")
    unit_entitlement: Optional[float] = Field(None, gt=0, le=1, description="ACT units: this unit's share of the block")
    growth_rate: Growth = 0.03
    growth_by_year: dict[TaxYear, Growth] = Field(default_factory=dict, max_length=60, description="Growth for single tax years")
    growth_range: Annotated[float, Field(ge=0, le=0.1, allow_inf_nan=False)] = Field(0, description="Also return values this much lower and higher")
    valuations: list["Valuation"] = Field(default_factory=list, max_length=50)

    @model_validator(mode="after")
    def block_and_entitlement_together(self) -> Self:
        """The ACT works out a unit's land tax from both figures."""
        if (self.block_value_cents is None) != (self.unit_entitlement is None):
            raise ValueError("Enter both the block value and the unit entitlement")
        if self.block_value_cents is not None and (self.state != "ACT" or self.dwelling == "house"):
            raise ValueError("Block value and unit entitlement are only for ACT units and townhouses")
        return self


class Valuation(Strict):
    """What the property was really worth on a day."""

    date: Date = Field(ge=Date(1980, 1, 1), le=Date(2250, 1, 1))
    value_cents: Annotated[Cents, Field(gt=0)]


class Loan(Strict):
    """Loan terms. Extras are paid on top of the required repayment."""

    amount_cents: Cents = Field(description="Without any insurance the lender adds")
    annual_rate: Rate
    term_months: int = Field(gt=0, le=600)
    start_date: date = Field(default_factory=date.today, ge=date(1980, 1, 1), le=date(2200, 1, 1), description="First repayment")
    fees_cents: Cents = 0
    lmi_cents: Cents = Field(0, description="Lenders mortgage insurance")
    lmi_borrowed: bool = Field(False, description="The lender added the insurance to the loan")
    bank_fee_monthly_cents: Cents = 0
    extra_monthly_cents: Cents = 0
    repayment_mode: Literal["reset", "hold"] = Field("reset", description="hold: keep paying the same when the rate falls")
    repayment_cents: Cents = Field(0, description="What is paid each month, when it is more than the required repayment")
    interest_only_months: int = Field(0, ge=0, le=180)
    interest_basis: Literal["monthly", "daily"] = "monthly"
    frequency: Literal["monthly", "fortnightly", "weekly"] = Field("monthly", description="Anything but monthly uses daily interest")
    accelerated: bool = Field(True, description="Pay half (or a quarter) of the monthly repayment each time")
    offset_cents: Cents = 0
    offset_monthly_cents: Cents = 0
    rate_changes: list[RateChange] = Field(default_factory=list, max_length=50)
    lump_sums: list[LumpSum] = Field(default_factory=list, max_length=100)
    minimums: list[Minimum] = Field(default_factory=list, max_length=50, description="The lender's own minimums, used in place of the estimate")
    pay_changes: list[PayChange] = Field(default_factory=list, max_length=50, description="What is paid each month from a date")
    statement: Optional[Statement] = None
    bank_interest: dict[TaxYear, Cents] = Field(default_factory=dict, max_length=60, description="Tax year to the interest on the bank's yearly summary")

    @property
    def daily(self) -> bool:
        """Whether interest is worked out by the day."""
        return self.interest_basis == "daily" or self.frequency != "monthly"

    @property
    def borrowed_cents(self) -> int:
        """The debt on the first day."""
        return self.amount_cents + (self.lmi_cents if self.lmi_borrowed else 0)

    @model_validator(mode="after")
    def dates_and_months_fit(self) -> Self:
        """Interest-only ends inside the term, and no rate change silently replaces another."""
        if self.interest_only_months >= self.term_months:
            raise ValueError("The interest-only period must be shorter than the loan")
        due = due_dates(self.start_date, self.term_months)
        seen: set[int] = set()
        for change in self.rate_changes:
            month = month_of(change.model_dump(), due)
            if month <= self.term_months and month in seen and not (self.daily and change.date):
                raise ValueError(f"Two rate changes fall in {due[month - 1]:%B %Y}")
            seen.add(month)
        return self


class Rent(Strict):
    """One tenant's rent, such as a room or a granny flat."""

    label: str = Field("Rent", min_length=1, max_length=60)
    weekly_cents: Cents
    actuals: dict[TaxYear, Cents] = Field(default_factory=dict, max_length=60, description="Tax year to the rent really received")
    forecast: Forecast = "actual"


class RentChange(Strict):
    """A new weekly rent from a day."""

    date: Date = Field(ge=Date(1980, 1, 1), le=Date(2250, 1, 1))
    weekly_cents: Cents


class FeeChange(Strict):
    """A new management rate from a day, such as when the agent changes."""

    date: Date = Field(ge=Date(1980, 1, 1), le=Date(2250, 1, 1))
    rate: Rate


class Income(Strict):
    """Rent before vacancies and the manager's share of what is collected."""

    weekly_rent_cents: Cents = 0
    actuals: dict[TaxYear, Cents] = Field(default_factory=dict, max_length=60, description="Tax year to the rent really received")
    forecast: Forecast = "actual"
    other_rents: list[Rent] = Field(default_factory=list, max_length=10)
    paid: Literal["weekly", "fortnightly", "monthly"] = "monthly"
    rent_changes: list[RentChange] = Field(default_factory=list, max_length=60, description="Growth then starts from the last one")
    first_payment_date: Optional[date] = Field(None, ge=date(1980, 1, 1), le=date(2250, 1, 1), description="Defaults to when it is first available to rent")
    letting_fee_weeks: float = Field(0, ge=0, le=12, allow_inf_nan=False, description="Weeks of rent for each new tenant")
    new_tenant_every_years: int = Field(1, ge=1, le=40)
    vacancy_weeks: float = Field(2, ge=0, le=52, allow_inf_nan=False)
    renewal_fee_weeks: float = Field(0, ge=0, le=12, allow_inf_nan=False, description="Weeks of rent for each year the tenant stays")
    management_rate: Rate = Field(0.07, description="Share of the rent collected, with GST")
    management_changes: list[FeeChange] = Field(default_factory=list, max_length=30)
    management_actuals: dict[TaxYear, Cents] = Field(default_factory=dict, max_length=60, description="Tax year to the management fee really paid")
    management_forecast: Forecast = "actual"
    growth_rate: Growth = 0.03

    @model_validator(mode="after")
    def one_change_a_day(self) -> Self:
        """Two rents or two rates can't start on one day."""
        if len({c.date for c in self.rent_changes}) != len(self.rent_changes):
            raise ValueError("Two rent changes have the same date")
        if len({c.date for c in self.management_changes}) != len(self.management_changes):
            raise ValueError("Two management rates start on the same date")
        return self


class AnnualCosts(Strict):
    """Yearly holding costs in cents, all required so that none is left out by accident."""

    strata_cents: Cents
    council_rates_cents: Cents
    water_sewerage_cents: Cents
    insurance_cents: Cents
    maintenance_cents: Cents


class Bill(Strict):
    """One real bill, on the day it is due. A one-off never changes the forecast."""

    date: Date = Field(ge=Date(1980, 1, 1), le=Date(2250, 1, 1))
    amount_cents: Cents
    note: str = Field("", max_length=80)
    one_off: bool = False


class CostChange(Strict):
    """A new yearly amount from a day. Bills then fall in that month and evenly after it."""

    date: Date = Field(ge=Date(1980, 1, 1), le=Date(2250, 1, 1))
    amount_cents: Cents = Field(description="For a whole year")
    times_a_year: Literal[1, 2, 4, 12, 26, 52] = 12


class CostLine(Strict):
    """A named cost. The amount is for a whole year, however many bills it is paid in."""

    id: str = Field(pattern=r"^[a-z0-9_]{1,40}$")
    label: str = Field(min_length=1, max_length=60)
    amount_cents: Cents
    times_a_year: Literal[1, 2, 4, 12, 26, 52] = 12
    due_month: int = Field(7, ge=1, le=12, description="Calendar month of one of the bills")
    growth_rate: Optional[Growth] = Field(None, description="Defaults to cost_growth_rate")
    grows_from_year: int = Field(2, ge=2, le=40, description="First year of ownership that costs more")
    actuals: dict[TaxYear, Cents] = Field(default_factory=dict, max_length=60, description="Tax year to the amount really paid")
    forecast: Forecast = "actual"
    bills: list[Bill] = Field(default_factory=list, max_length=300)
    changes: list[CostChange] = Field(default_factory=list, max_length=30)
    end_date: Optional[date] = Field(None, ge=date(1980, 1, 1), le=date(2250, 1, 1), description="The last day it is charged")

    @model_validator(mode="after")
    def bills_or_a_total(self) -> Self:
        """A tax year has its bills or its total, not both, and one amount starts on a day."""
        both = sorted({tax_year(b.date) for b in self.bills}.intersection(self.actuals))
        if both:
            raise ValueError(f"{self.label} has both bills and a yearly amount for {both[0] - 1}-{both[0] % 100:02}. Remove one of them")
        if len({c.date for c in self.changes}) != len(self.changes):
            raise ValueError(f"{self.label} has two new amounts on the same date")
        return self


RESERVED_COSTS = {"management", "letting", "land_tax", "bank_fees"}  # worked out, not entered


class LandTax(Strict):
    """Whether land tax is charged, and the amount if the owner knows it."""

    applies: bool = True
    annual_cents: Optional[Cents] = Field(None, description="From the owner's notice; estimated when missing")
    actuals: dict[TaxYear, Cents] = Field(default_factory=dict, max_length=60, description="Tax year to the land tax really paid")
    forecast: Forecast = "actual"


class Purchase(Strict):
    """What it costs to buy on top of the price, and the facts that decide which tax rules apply."""

    stamp_duty_cents: Optional[Cents] = Field(None, description="Estimated from the state's investor scale when missing")
    legal_cents: Cents = 0
    inspection_cents: Cents = 0
    registration_cents: Cents = 0
    searches_cents: Cents = Field(0, description="Certificates and title searches")
    adjustments_cents: Adjustment = Field(0, description="Rates, water and strata the seller had paid in advance, less any owing")
    building_work_cents: Cents = Field(0, description="Structural improvements before the first tenant")
    removable_items_cents: Cents = Field(0, description="Improvements that can be removed, such as blinds")
    building_work_in_report: bool = Field(False, description="The surveyor's report already claims the building work")
    removable_items_in_report: bool = Field(False, description="The surveyor's report already claims the removable items")
    furnishings_cents: Cents = 0
    rebate_cents: Cents = Field(0, description="Cash back from the builder or seller")
    contract_date: Optional[date] = Field(None, ge=date(1980, 1, 1), le=date(2200, 1, 1), description="Defaults to settlement")
    settlement_date: Optional[date] = Field(None, ge=date(1980, 1, 1), le=date(2200, 1, 1), description="Defaults to a month before the first repayment")
    first_rented_date: Optional[date] = Field(None, ge=date(1980, 1, 1), le=date(2250, 1, 1), description="First available to rent. Defaults to settlement")
    new_build: bool = Field(False, description="A newly built home that adds to supply, bought by its first owner")


class DepreciationYear(Strict):
    """One line of a quantity surveyor's report, with the claim under each method."""

    tax_year: int = Field(ge=1980, le=2300)
    diminishing_cents: Cents = 0
    prime_cents: Cents = 0
    building_cents: Optional[Cents] = Field(None, description="The building part of either claim")


class Owner(Strict):
    """One owner's legal share and other income."""

    share: float = Field(gt=0, le=1, allow_inf_nan=False)
    other_income_cents: Cents = 0
    tax_rate: Optional[TaxRate] = Field(None, description="Used in place of the income: tax on the next dollar, with Medicare")
    schedule: list[DepreciationYear] = Field(default_factory=list, max_length=60, description="The owner's own report, at their share")

    @model_validator(mode="after")
    def one_line_a_year(self) -> Self:
        """A report has one line a year."""
        if len({y.tax_year for y in self.schedule}) != len(self.schedule):
            raise ValueError("An owner's depreciation schedule has the same year twice")
        return self


class Tax(Strict):
    """The owners' other income, and what a quantity surveyor's report says can be depreciated."""

    other_income_cents: Cents = Field(0, description="Taxable income before this property")
    tax_rate: Optional[TaxRate] = Field(None, description="Used in place of the income: tax on the next dollar, with Medicare")
    construction_cost_cents: Cents = Field(0, description="Original building cost, claimed at 2.5% a year for 40 years")
    building_age_years: int = Field(0, ge=0, le=200)
    fixtures_cents: Cents = Field(0, description="New fixtures in the price. Ignored unless it is a new build")
    asset_life_years: float = Field(10, ge=1, le=40, allow_inf_nan=False)
    diminishing: bool = True
    owners: list[Owner] = Field(default_factory=list, max_length=4, description="Leave out when one person owns it all")
    schedule: list[DepreciationYear] = Field(default_factory=list, max_length=60, description="Replaces the building and fixtures estimates")
    interest_method: Optional[Literal["charged", "accrued"]] = Field(
        None, description="Deduct interest when it is charged or as it builds up. When missing, a loan with a statement uses charged")

    @model_validator(mode="after")
    def shares_and_years_add_up(self) -> Self:
        """Shares cover the whole property, and a report has one line a year."""
        if self.owners and abs(sum(o.share for o in self.owners) - 1) > 0.0001:
            raise ValueError("The owners' shares must add to 100%")
        if len({y.tax_year for y in self.schedule}) != len(self.schedule):
            raise ValueError("The depreciation schedule has the same year twice")
        return self


class Sale(Strict):
    """Selling costs, inflation and the savings rate the investment is compared with."""

    selling_rate: Rate = 0.025
    selling_fixed_cents: Cents = 0
    inflation_rate: Annotated[float, Field(ge=0, le=0.2, allow_inf_nan=False)] = 0.025
    savings_rate: Annotated[float, Field(ge=0, le=0.2, allow_inf_nan=False)] = 0.04


class AnalysisRequest(Strict):
    """Everything one analysis needs. Missing costs fall back to the dwelling's typical ones."""

    property: Property
    loan: Optional[Loan] = Field(None, description="A single loan. Use this or loans")
    loans: list[Loan] = Field(default_factory=list, max_length=4, description="A loan split into parts")
    income: Income
    annual_costs: Optional[AnnualCosts] = Field(None, description="Defaults to typical costs for the dwelling")
    cost_lines: Optional[list[CostLine]] = Field(None, max_length=40, description="Named costs. Used in place of annual_costs")
    land_tax: LandTax = Field(default_factory=LandTax)
    cost_growth_rate: Growth = 0.03
    purchase: Purchase = Field(default_factory=Purchase)
    tax: Tax = Field(default_factory=Tax)
    sale: Sale = Field(default_factory=Sale)
    as_of: Optional[date] = Field(None, ge=date(1980, 1, 1), le=date(2250, 1, 1), description="The day to treat as today")

    @property
    def parts(self) -> list[Loan]:
        """The loan's parts, whichever way they were sent."""
        return self.loans or [self.loan]

    @property
    def settled(self) -> date:
        """The day ownership starts. Without a date it is a month before the first repayment, or the contract if later."""
        first = self.parts[0].start_date
        if self.purchase.settlement_date:
            return self.purchase.settlement_date
        return min(first, max(month_before(first), self.purchase.contract_date or date.min))

    @model_validator(mode="after")
    def sections_agree(self) -> Self:
        """Checks that need more than one section: loan parts, the order of dates, and cost names."""
        if (self.loan is None) == (not self.loans):
            raise ValueError("Send either loan or loans")
        first = self.parts[0].start_date
        if any(part.start_date != first for part in self.parts):
            raise ValueError("Every part of the loan must have the same first repayment date")
        bought, settled = self.purchase, self.settled
        if bought.contract_date and bought.contract_date > settled:
            raise ValueError("The contract must be signed on or before settlement")
        if settled > first:
            raise ValueError("Settlement must be on or before the first repayment")
        # Month k of ownership ends at repayment k. A longer wait would put every repayment in the wrong month and tax year.
        if first >= due_dates(settled, 3)[2]:
            raise ValueError("The first repayment must be less than two months after settlement")
        if bought.first_rented_date and bought.first_rented_date < settled:
            raise ValueError("The property can't be rented before settlement")
        if self.income.first_payment_date and self.income.first_payment_date < settled:
            raise ValueError("The first rent payment can't be before settlement")
        for line in self.cost_lines or []:
            if any(bill.date < settled for bill in line.bills):
                raise ValueError(f"{line.label} has a bill dated before settlement. Put what you repaid the seller under Settlement adjustments")
        days = [v.date for v in self.property.valuations]
        if len(set(days)) != len(days) or any(day <= settled for day in days):
            raise ValueError("Known values need different dates, all after settlement")
        ids = [line.id for line in self.cost_lines or []]
        if len(set(ids)) != len(ids) or RESERVED_COSTS.intersection(ids):
            raise ValueError("Each cost needs its own name")
        return self


class Offer(Strict):
    """A loan to compare. The term stays the same when it is left out."""

    name: str = Field(min_length=1, max_length=60)
    annual_rate: Rate
    fixed_months: int = Field(0, ge=0, le=180)
    revert_rate: Optional[Rate] = Field(None, description="The rate after the fixed period")
    term_months: Optional[int] = Field(None, gt=0, le=600)
    upfront_cents: Cents = 0
    yearly_cents: Cents = 0
    cashback_cents: Cents = 0


class Switching(Strict):
    """What it costs to leave the current lender."""

    discharge_cents: Cents = 0
    registration_cents: Cents = 0
    title_search_cents: Cents = 0
    valuation_cents: Cents = 0
    settlement_cents: Cents = 0
    break_cents: Cents = 0
    lmi_cents: Cents = 0


class CompareRequest(Strict):
    """The current loan and up to four offers."""

    balance_cents: Annotated[Cents, Field(gt=0)]
    months_left: int = Field(gt=0, le=600)
    current: Offer
    offers: list[Offer] = Field(min_length=1, max_length=4)
    switching: Switching = Field(default_factory=Switching)
