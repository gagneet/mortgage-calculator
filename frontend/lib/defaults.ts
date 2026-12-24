// @featuretrace:property-analysis — the inputs a new property starts with
// Layer: frontend
// Data flow: GET /api/property/options -> startingInputs() -> page, scenarios
// Related: frontend/app/page.tsx, frontend/lib/scenarios.ts
import { USUAL_COSTS, type AnalysisRequest, type CostLine, type DwellingId, type Loan, type Options } from "./api";
import { addMonths, today } from "./dates";

/** What each usual cost is called on the page. */
export const USUAL_LABELS: Record<(typeof USUAL_COSTS)[number], string> = {
  strata: "Strata levies",
  council_rates: "Council rates",
  water_sewerage: "Water and sewerage",
  insurance: "Insurance",
  maintenance: "Repairs and upkeep",
};

/** A cost line with nothing entered yet. */
export const costLine = (id: string, label: string, amount_cents = 0): CostLine => ({
  id, label, amount_cents, times_a_year: 12, due_month: 7, growth_rate: null, grows_from_year: 2, actuals: {}, forecast: "actual",
  bills: [], changes: [], end_date: null,
});

/** The typical yearly amount of a usual cost for a dwelling type. Undefined for a cost the user added. */
export const typicalCost = (options: Options, dwelling: DwellingId, id: string): number | undefined =>
  options.dwellings.find((d) => d.id === dwelling)?.annual_costs[`${id}_cents`];

/** One part of a loan with the usual terms. */
export const newLoan = (amount_cents: number, start_date: string): Loan => ({
  amount_cents,
  annual_rate: 0.065,
  term_months: 360,
  start_date,
  fees_cents: 0,
  lmi_cents: 0,
  lmi_borrowed: false,
  bank_fee_monthly_cents: 0,
  extra_monthly_cents: 0,
  repayment_mode: "reset",
  repayment_cents: 0,
  interest_only_months: 0,
  interest_basis: "monthly",
  frequency: "monthly",
  accelerated: true,
  offset_cents: 0,
  offset_monthly_cents: 0,
  rate_changes: [],
  lump_sums: [],
  minimums: [],
  pay_changes: [],
  statement: null,
  bank_interest: {},
});

/** What a new property starts with: a tax rate, so nobody has to enter an income, and the published average rate. Saved properties keep what they have. */
export function newInputs(options: Options): AnalysisRequest {
  const inputs = startingInputs(options);
  const rate = options.reference?.rules.investor_rate.rate;
  return { ...inputs, loans: inputs.loans.map((loan) => ({ ...loan, annual_rate: rate ?? loan.annual_rate })), tax: { ...inputs.tax, tax_rate: 0.32 } };
}

/** A typical ACT apartment bought today. Also fills any field a saved property doesn't have yet. */
export function startingInputs(options: Options, now = today()): AnalysisRequest {
  return {
    property: {
      dwelling: "apartment", state: "ACT", price_cents: 57_490_000, land_value_cents: null, block_value_cents: null,
      unit_entitlement: null, growth_rate: 0.03, growth_by_year: {}, growth_range: 0, valuations: [],
    },
    loans: [
      // The fee is the ACT mortgage registration.
      { ...newLoan(46_000_000, addMonths(now, 1)), fees_cents: 18_400, bank_fee_monthly_cents: 1_000 },
    ],
    income: {
      weekly_rent_cents: 55_000, actuals: {}, forecast: "actual", other_rents: [], paid: "monthly", rent_changes: [], first_payment_date: null, vacancy_weeks: 2, management_rate: 0.07,
      management_changes: [], management_actuals: {}, management_forecast: "actual", renewal_fee_weeks: 0,
      letting_fee_weeks: 0, new_tenant_every_years: 2, growth_rate: 0.03,
    },
    cost_lines: USUAL_COSTS.map((id) => costLine(id, USUAL_LABELS[id], typicalCost(options, "apartment", id))),
    land_tax: { applies: true, annual_cents: null, actuals: {}, forecast: "actual" },
    cost_growth_rate: 0.03,
    settlement: null,
    purchase: {
      stamp_duty_cents: null,
      legal_cents: 180_000,
      inspection_cents: 60_000,
      registration_cents: 49_600, // ACT title transfer
      searches_cents: 0,
      adjustments_cents: 0,
      building_work_cents: 0,
      removable_items_cents: 0,
      building_work_in_report: false,
      removable_items_in_report: false,
      furnishings_cents: 0,
      rebate_cents: 0,
      contract_date: now,
      settlement_date: now,
      first_rented_date: null,
      new_build: false,
    },
    tax: {
      other_income_cents: 10_000_000, tax_rate: null, owners: [], construction_cost_cents: 0, building_age_years: 0, fixtures_cents: 0,
      asset_life_years: 10, diminishing: true, schedule: [], interest_method: null,
    },
    sale: { selling_rate: 0.025, selling_fixed_cents: 300_000, inflation_rate: 0.025, savings_rate: 0.04 },
  };
}
