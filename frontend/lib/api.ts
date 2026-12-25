// @featuretrace:property-analysis — types and requests for the analysis API
// Layer: frontend
// Data flow: page -> analyse(), reconcile(), compareLoans() -> POST /api/property/*
// Related: frontend/app/page.tsx, backend/app/routes/property.py
import { today } from "./dates";

/** The usual yearly costs, which every dwelling type has a typical amount for. */
export const USUAL_COSTS = ["strata", "council_rates", "water_sewerage", "insurance", "maintenance"] as const;

/** Dwelling types the API has typical costs for. */
export type DwellingId = "house" | "townhouse" | "villa" | "apartment" | "unit";

/** Each state's rent rule, the lenders' test and the published rates, with where they come from. */
export interface Rules {
  checked: string;
  rent_rises: Record<string, { every_months: number; notice: string; notice_days: number; capped: boolean; source: string }>;
  canberra_rents: { yearly_change: number; month: string; source: string };
  lender_test: { buffer: number; source: string };
  investor_rate: { rate: number; month: string; source: string };
}

/** One ordinary year at today's rent, rate, costs and rules. Nothing grows. */
export interface Reality {
  weekly_rent_cents: number;
  rent_cents: number;
  costs: { id: string; label: string; cents: number }[];
  total_costs_cents: number;
  balance_cents: number;
  annual_rate: number;
  interest_cents: number;
  principal_cents: number;
  repayment_cents: number;
  needed_cents: number;
  months_left: number;
  /** Whether any part of the loan is in its interest-only period. */
  interest_only: boolean;
  /** Rent less costs and repayments, before tax. Negative when it comes out of the owner's pocket. */
  cash_cents: number;
  depreciation_cents: number;
  taxable_cents: number;
  tax_cents: number;
  losses_wait: boolean;
  after_tax_cents: number;
  rent_to_break_even_cents: number | null;
  rate_step: number;
  step_cents: number;
  tested_rate: number;
  tested_cents: number;
  rent_rise: { since: string | null; allowed_from: string | null; notice_by: string | null; cap_rate: number | null; most_cents: number | null };
}

/** Choices for the form: dwellings with typical costs, and states with their tax sources. */
export interface Options {
  dwellings: { id: DwellingId; label: string; land_share: number; annual_costs: Record<string, number> }[];
  states: { id: string; label: string; land_tax_period: string; land_tax_source: string | null; land_tax_first_year: number; duty_period: string; duty_source: string }[];
  reference: {
    cash_rate: { source: string; checked: string; rows: { date: string; rate: number }[] };
    inflation: { source: string; checked: string; to: string; averages: { years: number; rate: number }[] };
    act_rent_limit_source: string;
    rules: Rules;
  };
}

/** A new rate from a date. */
export interface RateChange {
  date: string;
  rate: number;
}
/** A one-off payment on a date. Negative for a redraw. */
export interface LumpSum {
  date: string;
  amount_cents: number;
}
/** The minimum repayment the lender has told the owner, from its first due date. */
export interface Minimum {
  date: string;
  amount_cents: number;
}
/** Kinds of line on a loan statement. */
export type RowType = "interest" | "repayment" | "extra" | "redraw" | "dishonour" | "fee" | "rate_change";
/** One line of the bank's loan statement. */
export interface StatementRow {
  date: string;
  type: RowType;
  amount_cents: number;
  rate: number | null;
  balance_cents: number | null;
}
/** What has really happened to a loan since the opening balance. */
export interface Statement {
  opened: string;
  opening_cents: number;
  rows: StatementRow[];
}

/** One part of the loan. Most people have only one. */
export interface Loan {
  amount_cents: number;
  annual_rate: number;
  term_months: number;
  start_date: string;
  fees_cents: number;
  lmi_cents: number;
  lmi_borrowed: boolean;
  bank_fee_monthly_cents: number;
  extra_monthly_cents: number;
  repayment_mode: "reset" | "hold";
  repayment_cents: number;
  interest_only_months: number;
  interest_basis: "monthly" | "daily";
  frequency: "monthly" | "fortnightly" | "weekly";
  accelerated: boolean;
  offset_cents: number;
  offset_monthly_cents: number;
  rate_changes: RateChange[];
  lump_sums: LumpSum[];
  minimums: Minimum[];
  /** What the owner chooses to pay each month from a date. */
  pay_changes: Minimum[];
  statement: Statement | null;
  /** Interest on the bank's yearly summary. */
  bank_interest: Actuals;
}

/** Real amounts by the calendar year each tax year ends in. */
export type Actuals = Record<string, number>;

/** What later years follow: the latest whole year's real amount, the plan, or any latest real amount. */
export type Forecast = "actual" | "planned" | "actual_unfinished";

/** One real bill, on the day it is due. A one-off never changes the forecast. */
export interface Bill {
  date: string;
  amount_cents: number;
  note: string;
  one_off: boolean;
}
/** A new yearly amount from a day. */
export interface CostChange {
  date: string;
  amount_cents: number;
  times_a_year: CostLine["times_a_year"];
}

/** The lines of a settlement statement. Kept with the property and never sent to the API. */
export interface Settlement {
  price_cents: number;
  deposits: { date: string; amount_cents: number }[];
  /** Adjustments are negative when they are in the buyer's favour. */
  rates_cents: number;
  water_cents: number;
  strata_cents: number;
  certificate_cents: number;
  platform_cents: number;
  changes_cents: number;
  allowance_cents: number;
  balance_due_cents: number;
}

/** A named cost. The amount is for a whole year, however many bills it is paid in. */
export interface CostLine {
  id: string;
  label: string;
  amount_cents: number;
  times_a_year: 1 | 2 | 4 | 12 | 26 | 52;
  due_month: number;
  growth_rate: number | null;
  grows_from_year: number;
  actuals: Actuals;
  forecast: Forecast;
  bills: Bill[];
  changes: CostChange[];
  end_date: string | null;
}

/** One line of a quantity surveyor's report. */
export interface DepreciationYear {
  tax_year: number;
  diminishing_cents: number;
  prime_cents: number;
  building_cents: number | null;
}

/** One analysis. Money is integer cents and rates are decimals; the API rejects unknown fields. */
export interface AnalysisRequest {
  property: {
    dwelling: DwellingId;
    state: string;
    price_cents: number;
    land_value_cents: number | null;
    block_value_cents: number | null;
    unit_entitlement: number | null;
    growth_rate: number;
    growth_by_year: Record<string, number>;
    growth_range: number;
    valuations: { date: string; value_cents: number }[];
  };
  loans: Loan[];
  income: {
    weekly_rent_cents: number;
    actuals: Actuals;
    forecast: Forecast;
    other_rents: { label: string; weekly_cents: number; actuals: Actuals }[];
    paid: "weekly" | "fortnightly" | "monthly";
    rent_changes: { date: string; weekly_cents: number }[];
    first_payment_date: string | null;
    vacancy_weeks: number;
    management_rate: number;
    management_changes: { date: string; rate: number }[];
    management_actuals: Actuals;
    management_forecast: Forecast;
    renewal_fee_weeks: number;
    letting_fee_weeks: number;
    new_tenant_every_years: number;
    growth_rate: number;
  };
  cost_lines: CostLine[];
  land_tax: { applies: boolean; annual_cents: number | null; actuals: Actuals; forecast: Forecast };
  cost_growth_rate: number;
  settlement: Settlement | null;
  purchase: {
    stamp_duty_cents: number | null;
    legal_cents: number;
    inspection_cents: number;
    registration_cents: number;
    searches_cents: number;
    adjustments_cents: number;
    building_work_cents: number;
    removable_items_cents: number;
    building_work_in_report: boolean;
    removable_items_in_report: boolean;
    furnishings_cents: number;
    rebate_cents: number;
    contract_date: string;
    settlement_date: string;
    first_rented_date: string | null;
    new_build: boolean;
  };
  tax: {
    other_income_cents: number;
    /** Used in place of the income: tax on the next dollar, with Medicare. */
    tax_rate: number | null;
    /** An owner's own report replaces their share of the property's. Properties saved before it existed have none. */
    owners: { share: number; other_income_cents: number; tax_rate?: number | null; schedule?: DepreciationYear[] }[];
    construction_cost_cents: number;
    building_age_years: number;
    fixtures_cents: number;
    asset_life_years: number;
    diminishing: boolean;
    schedule: DepreciationYear[];
    /** Null lets a loan with a statement count interest when it is charged. */
    interest_method: "charged" | "accrued" | null;
  };
  sale: { selling_rate: number; selling_fixed_cents: number; inflation_rate: number; savings_rate: number };
}

/** Totals for one version of the loan, in cents. All zero when there is no loan. */
export interface LoanSummary {
  months: number;
  first_payment_cents: number;
  required_payment_cents: number;
  payment_after_interest_only_cents: number | null;
  highest_payment_cents: number;
  total_interest_cents: number;
  total_paid_cents: number;
  payments: number;
}

/** One year of the projection, in cents. A negative cash flow is money out of pocket. */
export interface Year {
  year: number;
  rent_cents: number;
  costs: Record<string, number>;
  total_costs_cents: number;
  interest_cents: number;
  principal_cents: number;
  lump_sum_cents: number;
  cash_flow_cents: number;
  cumulative_cash_flow_cents: number;
  property_value_cents: number;
  loan_balance_cents: number;
  equity_cents: number;
}

/** Every month of ownership, as one array for each figure. */
export interface Months {
  start: string[];
  date: string[];
  tax_year: number[];
  rent_cents: number[];
  costs: Record<string, number[]>;
  annual_rate: number[];
  interest_cents: number[];
  principal_cents: number[];
  lump_sum_cents: number[];
  required_cents: number[];
  closing_cents: number[];
  scheduled_balance_cents: number[];
  value_cents: number[];
  actual_months: number;
}

/** One tax year (July to June), and the result of selling on its last day. Negative tax is a saving. */
export interface TaxYear {
  tax_year: number;
  /** The day the balance and value are for: 30 June, or the last day of ownership. */
  date: string;
  months: number;
  rent_cents: number;
  costs: Record<string, number>;
  total_costs_cents: number;
  interest_cents: number;
  principal_cents: number;
  lump_sum_cents: number;
  annual_rate: number;
  loan_balance_cents: number;
  property_value_cents: number;
  value_low_cents?: number;
  value_high_cents?: number;
  interest_so_far_cents: number;
  actual: boolean;
  owners: { share: number; tax_cents: number; waiting_losses_cents: number; depreciation_cents: number }[];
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
    not_paid_cents: number;
    offset_cents: number;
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

interface LoanFigures {
  without_changes: LoanSummary;
  scheduled: LoanSummary;
  actual: LoanSummary;
  rate_including_fees: number | null;
  borrowed_cents: number;
  paid_off: string | null;
}

/** What today's payment does at today's rate, and what extra payments have already done. */
export interface Standing {
  balance_cents: number;
  annual_rate: number;
  paying_cents: number;
  /** The level payment that clears the loan by the end of its term. */
  needed_cents: number;
  months_left: number;
  term_ends: string;
  months_at_this: number | null;
  finishes: string | null;
  owed_at_end_cents: number;
  ahead_cents: number;
  needed_without_cents: number;
  months_sooner: number | null;
  interest_saved_cents: number | null;
}

/** One choice of when to finish the loan. The payment replaces the whole monthly repayment. */
export interface FinishRow {
  years: number;
  date: string;
  monthly_cents: number;
  /** On top of what is paid now. Negative when what is paid now is already more. */
  extra_cents: number;
  interest_cents: number;
  interest_saved_cents: number;
}

/** The full answer: the loan, yields, rate rises, tax, returns, every year and every month. */
export interface Analysis {
  loan: LoanFigures & { lvr: number; lvr_with_fees: number; offset_saves_cents: number };
  loans: LoanFigures[];
  yields: { gross: number; net: number };
  break_even_tax_year: number | null;
  as_of: { date: string; started: boolean; loan_year: number; month: number; tax_year: number; balance_cents: number; annual_rate: number };
  /** The first repayment in the next year where the lender's minimum passes what is paid today. */
  minimum_warning: { date: string; annual_rate: number; required_cents: number; paying_cents: number } | null;
  reality: Reality;
  /** The loan today, with no guess about later rates. Null for a split loan, during interest-only and before it starts. */
  standing: Standing | null;
  /** What to pay a month to finish in a whole number of years from the next repayment. */
  finish_in: FinishRow[];
  stress: { annual_rate: number; monthly_payment_cents: number; interest_only_payment_cents: number | null; annual_cash_flow_cents: number }[];
  years: Year[];
  months: Months;
  land_tax_estimate_cents: number;
  land_value_cents: number;
  stamp_duty_estimate_cents: number;
  upfront: Record<string, number>;
  cash_needed_cents: number;
  savings_rate_after_tax: number;
  losses_quarantined: boolean;
  duty_deductible: boolean;
  tax_years: TaxYear[];
}

/** The bank's rows checked against daily interest. */
export interface Reconciled {
  rows: (StatementRow & {
    running_cents: number;
    expected_cents: number | null;
    difference_cents: number | null;
    interest_differs: boolean;
    balance_differs: boolean;
  })[];
  balance_cents: number;
  principal_cents: number;
  interest_cents: number;
  annual_rate: number;
  ignored_redraws: string[];
  interest_years: { tax_year: number; charged_cents: number; bank_cents: number | null }[];
  ahead_cents: number;
}

/** A loan to compare. */
export interface Offer {
  name: string;
  annual_rate: number;
  fixed_months: number;
  revert_rate: number | null;
  term_months: number | null;
  upfront_cents: number;
  yearly_cents: number;
  cashback_cents: number;
}

/** What one offer costs next to the current loan. */
export interface OfferResult {
  name: string;
  months: number;
  weekly_cents: number;
  fortnightly_cents: number;
  monthly_cents: number;
  yearly_cents: number;
  highest_payment_cents: number;
  once_cents: number;
  cost_2_years_cents: number;
  cost_5_years_cents: number;
  cost_full_cents: number;
  saved_full_cents: number;
  pays_for_itself_month: number | null;
  longer_term: boolean;
}

/** A refused request. `path` names the field, such as "loans.0.rate_changes". */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly path = "",
  ) {
    super(message);
  }
}

/** Turn a 422 body into one message and the field it belongs to. */
export function fieldError(body: unknown): ApiError {
  const first = (body as { detail?: { loc?: (string | number)[]; msg?: string }[] } | null)?.detail?.[0];
  const text = (first?.msg ?? "One of the amounts can't be used").replace(/^Value error, /, "");
  return new ApiError(`${text}.`, (first?.loc ?? []).slice(1).join("."));
}

async function send(path: string, init?: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(`/api/property/${path}`, init);
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError("Can't reach the calculator. Check your connection, then change any amount to try again.");
  }
  if (response.status === 422) throw fieldError(await response.json().catch(() => null));
  if (!response.ok) {
    throw new ApiError("The calculator isn't responding. Wait a moment, then change any amount to try again.");
  }
  return response;
}

/** What is sent. The settlement statement stays in the browser. */
export const requestBody = (body: unknown) => JSON.stringify(body, (key, value) => (key === "settlement" ? undefined : value));

const post = (path: string, body: unknown, signal?: AbortSignal) =>
  send(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: requestBody(body), signal });

/** Load the form choices. Rejects with an AbortError when cancelled. */
export const getOptions = async (signal?: AbortSignal): Promise<Options> => (await send("options", { signal, cache: "no-cache" })).json();

/** Run one analysis. Rejects with an ApiError to show the user, or an AbortError when cancelled. */
export const analyse = async (body: AnalysisRequest, signal: AbortSignal): Promise<Analysis> =>
  (await post("analyse", { ...body, as_of: today() }, signal)).json();

/** Check one loan's statement rows. */
export const reconcile = async (loan: Loan, signal: AbortSignal): Promise<Reconciled> => (await post("reconcile", loan, signal)).json();

/** Compare the current loan with other offers. */
export const compareLoans = async (body: unknown, signal: AbortSignal): Promise<OfferResult[]> =>
  (await post("compare-loans", body, signal)).json();

/** The analysis as an Excel file. */
export const exportWorkbook = async (body: AnalysisRequest): Promise<Blob> => (await post("export", { ...body, as_of: today() })).blob();
