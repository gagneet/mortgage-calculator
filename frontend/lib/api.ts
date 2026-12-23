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

/** Choices for the form: dwellings with typical costs, and states with their land tax source. */
export interface Options {
  dwellings: { id: DwellingId; label: string; land_share: number; annual_costs: AnnualCosts }[];
  states: { id: string; label: string; land_tax_period: string; land_tax_source: string | null }[];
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
  costs: AnnualCosts & { management_cents: number; land_tax_cents: number };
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

/** The full answer: three versions of the loan, yields, rate stress, every year and every repayment. */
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
