// @featuretrace:property-analysis — types and requests for the analysis API
// Layer: frontend
// Data flow: page -> analyse() -> POST /api/property/analyse
// Related: frontend/app/page.tsx, backend/app/routes/property.py
/** The yearly costs a user can edit, in the order they are shown. */
export const COST_KEYS = [
  "strata_cents",
  "council_rates_cents",
  "water_sewerage_cents",
  "insurance_cents",
  "maintenance_cents",
] as const;
/** One editable yearly cost. */
export type CostKey = (typeof COST_KEYS)[number];
/** Every editable cost, in cents a year. */
export type AnnualCosts = Record<CostKey, number>;

/** Dwelling types the API has typical costs for. */
export type DwellingId = "house" | "townhouse" | "villa" | "apartment" | "unit";

/** Choices for the form: dwellings with typical costs, and states with their tax sources. */
export interface Options {
  dwellings: { id: DwellingId; label: string; land_share: number; annual_costs: AnnualCosts }[];
  states: { id: string; label: string; land_tax_period: string; land_tax_source: string | null; duty_period: string; duty_source: string }[];
}

/** One analysis. Money is integer cents and rates are decimals; the API rejects unknown fields. */
export interface AnalysisRequest {
  property: {
    dwelling: DwellingId;
    state: string;
    price_cents: number;
    land_value_cents: number | null;
    growth_rate: number;
  };
  loan: {
    amount_cents: number;
    annual_rate: number;
    term_months: number;
    start_date: string;
    fees_cents: number;
    lmi_cents: number;
    bank_fee_monthly_cents: number;
    extra_monthly_cents: number;
    rate_changes: { month: number; rate: number }[];
  };
  income: {
    weekly_rent_cents: number;
    vacancy_weeks: number;
    management_rate: number;
    growth_rate: number;
  };
  annual_costs: AnnualCosts;
  land_tax: { applies: boolean; annual_cents: number | null };
  cost_growth_rate: number;
  purchase: {
    stamp_duty_cents: number | null;
    legal_cents: number;
    inspection_cents: number;
    registration_cents: number;
    furnishings_cents: number;
    rebate_cents: number;
    contract_date: string;
    new_build: boolean;
  };
  tax: {
    other_income_cents: number;
    construction_cost_cents: number;
    building_age_years: number;
    fixtures_cents: number;
    asset_life_years: number;
    diminishing: boolean;
  };
  sale: { selling_rate: number; selling_fixed_cents: number; inflation_rate: number; savings_rate: number };
}

/** Totals for one version of the loan, in cents. All zero when there is no loan. */
export interface LoanSummary {
  months: number;
  first_payment_cents: number;
  highest_payment_cents: number;
  total_interest_cents: number;
  total_paid_cents: number;
}

/** One year of the projection, in cents. A negative cash flow is money out of pocket. */
export interface Year {
  year: number;
  rent_cents: number;
  costs: AnnualCosts & { management_cents: number; land_tax_cents: number; bank_fees_cents: number };
  total_costs_cents: number;
  interest_cents: number;
  principal_cents: number;
  cash_flow_cents: number;
  cumulative_cash_flow_cents: number;
  property_value_cents: number;
  loan_balance_cents: number;
  equity_cents: number;
}

/** One loan repayment, in cents. */
export interface ScheduleRow {
  month: number;
  date: string;
  annual_rate: number;
  opening_cents: number;
  interest_cents: number;
  principal_cents: number;
  payment_cents: number;
  closing_cents: number;
}

/** One tax year (July to June), and the result of selling on its last day. Negative tax is a saving. */
export interface TaxYear {
  tax_year: number;
  months: number;
  rent_cents: number;
  deductions: {
    running_costs_cents: number;
    interest_cents: number;
    loan_costs_cents: number;
    building_cents: number;
    fixtures_cents: number;
    stamp_duty_cents: number;
  };
  taxable_cents: number;
  tax_cents: number;
  waiting_losses_cents: number;
  before_tax_cents: number;
  after_tax_cents: number;
  cumulative_cents: number;
  sale: {
    price_cents: number;
    selling_costs_cents: number;
    loan_repaid_cents: number;
    taxable_gain_cents: number;
    tax_cents: number;
    in_hand_cents: number;
    cash_put_in_cents: number;
    profit_cents: number;
    profit_today_cents: number;
    roi: number | null;
    annual_return: number | null;
    real_annual_return: number | null;
    ahead_of_savings_cents: number;
  };
}

/** The full answer: three versions of the loan, yields, rate stress, tax, returns, every year and every repayment. */
export interface Analysis {
  loan: {
    without_changes: LoanSummary;
    scheduled: LoanSummary;
    actual: LoanSummary;
    rate_including_fees: number | null;
    lvr: number;
  };
  yields: { gross: number; net: number };
  break_even_year: number | null;
  stress: { annual_rate: number; monthly_payment_cents: number; annual_cash_flow_cents: number }[];
  years: Year[];
  schedule: ScheduleRow[];
  land_tax_estimate_cents: number;
  land_value_cents: number;
  stamp_duty_estimate_cents: number;
  upfront: {
    deposit_cents: number;
    stamp_duty_cents: number;
    legal_cents: number;
    inspection_cents: number;
    registration_cents: number;
    loan_fees_cents: number;
    lmi_cents: number;
    furnishings_cents: number;
    rebate_cents: number;
  };
  cash_needed_cents: number;
  savings_rate_after_tax: number;
  losses_quarantined: boolean;
  duty_deductible: boolean;
  tax_years: TaxYear[];
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/property/${path}`, init);
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new Error("Can't reach the calculator. Check your connection, then change any amount to try again.");
  }
  if (response.status === 422) {
    throw new Error("One of the amounts can't be used. Check the price, loan and dates.");
  }
  if (!response.ok) {
    throw new Error("The calculator isn't responding. Wait a moment, then change any amount to try again.");
  }
  return response.json();
}

/** Load the form choices. Rejects with an AbortError when cancelled. */
export const getOptions = (signal: AbortSignal) => request<Options>("options", { signal });

/** Run one analysis. Rejects with a message to show the user, or an AbortError when cancelled. */
export const analyse = (body: AnalysisRequest, signal: AbortSignal) =>
  request<Analysis>("analyse", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
