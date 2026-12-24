// @featuretrace:property-analysis — what each report column holds and how it is written
// Layer: frontend
// Data flow: TaxYear[], MonthRow[] -> Column[] -> ReportTable, toCsv()
// Related: frontend/components/ReportTable.tsx, frontend/lib/export.ts
import type { Months, TaxYear } from "./api";
import { dollars, dollarsAndCents, duration, monthName, percent, taxYearName } from "./format";
import type { MonthRow } from "./months";

/** One report column. The table, the phone layout and the export are all drawn from it. */
export interface Column<Row> {
  id: string;
  label: string;
  /** Columns in a group are switched on and off together. "Main" is always shown. */
  group: string;
  /** Raw: cents, a rate or an ISO date. */
  value: (row: Row) => number | string | null;
  kind: "cents" | "centsExact" | "rate" | "date" | "year" | "count" | "text";
  total?: "sum" | "last";
  signed?: boolean;
  help?: string;
  /** Shown on a phone before the row is opened. */
  primary?: boolean;
}

/** A value as the table shows it. */
export function show(kind: Column<never>["kind"], value: number | string | null): string {
  if (value === null) return "n/a";
  if (typeof value === "string") return kind === "date" ? monthName(value) : value;
  if (kind === "cents") return dollars(value);
  if (kind === "centsExact") return dollarsAndCents(value);
  if (kind === "rate") return percent(value);
  return kind === "year" ? taxYearName(value) : String(value);
}

/** A total for the columns that have one. Balances and rates never do: they show the last row instead. */
export function totalOf<Row>(column: Column<Row>, rows: Row[]): number | string | null {
  if (!column.total || !rows.length) return null;
  if (column.total === "last") return column.value(rows[rows.length - 1]);
  return rows.reduce((sum, row) => sum + Number(column.value(row) ?? 0), 0);
}

/** A tax year's name, with the number of months when it isn't a whole one. */
export const yearLabel = (row: { tax_year: number; months: number }) =>
  `${taxYearName(row.tax_year)}${row.months < 12 ? `, ${duration(row.months)}` : ""}`;

const year: Column<TaxYear> = { id: "year", label: "Year", group: "Main", kind: "text", value: yearLabel };

/** The year by year report. Costs are shown as money out. */
export function yearColumns(costs: { id: string; label: string }[]): Column<TaxYear>[] {
  const cents = (id: string, label: string, group: string, value: (row: TaxYear) => number, more: Partial<Column<TaxYear>> = {}): Column<TaxYear> => ({
    id, label, group, value, kind: "cents", total: "sum", ...more,
  });
  return [
    year,
    cents("rent", "Rent", "Main", (r) => r.rent_cents),
    cents("costs", "Costs", "Main", (r) => -r.total_costs_cents, { help: "Every holding cost. Loan interest is separate." }),
    cents("interest", "Interest", "Main", (r) => -r.interest_cents, { help: "For the months of ownership that start in the year, so the last charge can be in July." }),
    cents("principal", "Principal", "Main", (r) => -r.principal_cents),
    cents("tax", "Tax", "Main", (r) => -r.tax_cents, { signed: true, help: "A plus is tax you save." }),
    cents("cash", "Cash after tax", "Main", (r) => r.after_tax_cents, { signed: true, primary: true }),
    cents("balance", "Owed at 30 June", "Main", (r) => r.loan_balance_cents, { total: "last", primary: true, help: "After the last repayment and any extra paid by that day. Interest since then isn't included." }),
    ...costs.map(({ id, label }) => cents(`cost_${id}`, label, "Each cost", (r) => -(r.costs[`${id}_cents`] ?? 0))),
    { id: "rate", label: "Rate at year end", group: "Loan", kind: "rate", value: (r) => (r.loan_balance_cents ? r.annual_rate : null) },
    cents("lump", "Lump sums", "Loan", (r) => -r.lump_sum_cents),
    cents("taxable", "Taxable result", "Tax", (r) => r.taxable_cents, { signed: true }),
    cents("before", "Cash before tax", "Tax", (r) => r.before_tax_cents, { signed: true }),
    cents("waiting", "Losses waiting", "Tax", (r) => r.waiting_losses_cents, { total: "last", help: "Losses that can't reduce tax on wages yet. They come off later rent or the gain when you sell." }),
    cents("value", "Property value", "Position", (r) => r.property_value_cents, { total: "last" }),
    cents("equity", "Equity", "Position", (r) => r.property_value_cents - r.loan_balance_cents, { total: "last" }),
    cents("so_far", "Cash so far", "Position", (r) => r.cumulative_cents, { total: "last", signed: true }),
  ];
}

/** Deductions and tax for each year. */
export const TAX_COLUMNS: Column<TaxYear>[] = [
  year,
  { id: "rent", label: "Rent", group: "Main", kind: "cents", total: "sum", value: (r) => r.rent_cents },
  { id: "running", label: "Running costs", group: "Main", kind: "cents", total: "sum", value: (r) => r.deductions.running_costs_cents },
  { id: "interest", label: "Interest", group: "Main", kind: "cents", total: "sum", value: (r) => r.deductions.interest_cents },
  {
    id: "depreciation", label: "Depreciation", group: "Main", kind: "cents", total: "sum", help: "Building, fixtures and furniture together.",
    value: (r) => r.deductions.building_cents + r.deductions.fixtures_cents,
  },
  { id: "taxable", label: "Taxable result", group: "Main", kind: "cents", total: "sum", signed: true, primary: true, value: (r) => r.taxable_cents },
  { id: "tax", label: "Tax", group: "Main", kind: "cents", total: "sum", primary: true, help: "A minus is tax you save.", value: (r) => r.tax_cents },
  { id: "waiting", label: "Losses waiting", group: "Main", kind: "cents", total: "last", help: "Losses that can't reduce tax on wages yet.", value: (r) => r.waiting_losses_cents },
  { id: "loan_costs", label: "Loan costs", group: "Each deduction", kind: "cents", total: "sum", value: (r) => r.deductions.loan_costs_cents },
  { id: "building", label: "Building", group: "Each deduction", kind: "cents", total: "sum", value: (r) => r.deductions.building_cents },
  { id: "fixtures", label: "Fixtures and furniture", group: "Each deduction", kind: "cents", total: "sum", value: (r) => r.deductions.fixtures_cents },
  { id: "duty", label: "Stamp duty", group: "Each deduction", kind: "cents", total: "sum", value: (r) => r.deductions.stamp_duty_cents },
];

/** The result of selling at the end of each year. */
export const SELLING_COLUMNS: Column<TaxYear>[] = [
  { ...year, label: "Sold in", kind: "year", value: (r) => r.tax_year },
  { id: "price", label: "Sale price", group: "Main", kind: "cents", value: (r) => r.sale.price_cents },
  { id: "loan", label: "Loan repaid", group: "Main", kind: "cents", help: "The balance on 30 June and the interest since the last repayment.", value: (r) => r.sale.loan_repaid_cents },
  { id: "tax", label: "Tax", group: "Main", kind: "cents", value: (r) => r.sale.tax_cents },
  { id: "in_hand", label: "Cash in hand", group: "Main", kind: "cents", value: (r) => r.sale.in_hand_cents },
  { id: "profit", label: "Profit", group: "Main", kind: "cents", signed: true, primary: true, value: (r) => r.sale.profit_cents },
  { id: "return", label: "Return a year", group: "Main", kind: "rate", primary: true, value: (r) => r.sale.annual_return },
  {
    id: "savings", label: "Against savings", group: "Main", kind: "cents", signed: true, value: (r) => r.sale.ahead_of_savings_cents,
    help: "The same money, put in on the same dates, in a savings account after tax.",
  },
  { id: "costs", label: "Selling costs", group: "Sale detail", kind: "cents", value: (r) => r.sale.selling_costs_cents },
  { id: "gain", label: "Taxable gain", group: "Sale detail", kind: "cents", value: (r) => r.sale.taxable_gain_cents },
  { id: "roi", label: "Return on cash", group: "Returns", kind: "rate", value: (r) => r.sale.roi },
  { id: "real", label: "After inflation", group: "Returns", kind: "rate", value: (r) => r.sale.real_annual_return },
  { id: "put_in", label: "Cash put in so far", group: "Cost of holding", kind: "cents", value: (r) => r.sale.cash_put_in_cents },
  { id: "interest", label: "Interest paid so far", group: "Cost of holding", kind: "cents", value: (r) => r.interest_so_far_cents },
];

/** One tax year of the loan, with its months. */
export interface LoanYear {
  tax_year: number;
  rows: MonthRow[];
}

/** Group repayments by tax year. */
export function loanYears(rows: MonthRow[]): LoanYear[] {
  const years = new Map<number, MonthRow[]>();
  for (const row of rows) years.set(row.tax_year, [...(years.get(row.tax_year) ?? []), row]);
  return [...years].map(([tax_year, months]) => ({ tax_year, rows: months }));
}

const added = (name: "interest_cents" | "principal_cents" | "payment_cents" | "lump_sum_cents") => (y: LoanYear) =>
  y.rows.reduce((sum, row) => sum + row[name], 0);
const lastRow = (y: LoanYear) => y.rows[y.rows.length - 1];

/** The loan by tax year. */
export const LOAN_COLUMNS: Column<LoanYear>[] = [
  { id: "year", label: "Year", group: "Main", kind: "year", value: (y) => y.tax_year },
  { id: "rate", label: "Rate at year end", group: "Main", kind: "rate", value: (y) => lastRow(y).annual_rate },
  { id: "opening", label: "Opening", group: "Main", kind: "cents", value: (y) => y.rows[0].opening_cents },
  { id: "interest", label: "Interest", group: "Main", kind: "cents", total: "sum", value: added("interest_cents") },
  { id: "principal", label: "Principal", group: "Main", kind: "cents", total: "sum", value: added("principal_cents") },
  { id: "payment", label: "Repayments", group: "Main", kind: "cents", total: "sum", primary: true, value: added("payment_cents") },
  { id: "lump", label: "Lump sums", group: "Main", kind: "cents", total: "sum", value: added("lump_sum_cents") },
  { id: "closing", label: "Closing", group: "Main", kind: "cents", total: "last", primary: true, help: "After the last repayment in the row, which can be in July.", value: (y) => lastRow(y).closing_cents },
];

/** Every repayment, to the cent. */
export const repaymentColumns = (daily: boolean): Column<MonthRow>[] => [
  { id: "date", label: "Date", group: "Main", kind: "date", value: (r) => r.date },
  { id: "rate", label: "Rate", group: "Main", kind: "rate", value: (r) => r.annual_rate },
  ...(daily ? [{ id: "days", label: "Days", group: "Main", kind: "count", value: (r: MonthRow) => r.days } as const] : []),
  { id: "opening", label: "Opening", group: "Main", kind: "centsExact", value: (r) => r.opening_cents },
  { id: "interest", label: "Interest", group: "Main", kind: "centsExact", value: (r) => r.interest_cents },
  { id: "principal", label: "Principal", group: "Main", kind: "centsExact", value: (r) => r.principal_cents },
  { id: "payment", label: "Repayment", group: "Main", kind: "centsExact", primary: true, value: (r) => r.payment_cents },
  { id: "lump", label: "Lump sum", group: "Main", kind: "centsExact", value: (r) => r.lump_sum_cents },
  { id: "closing", label: "Closing", group: "Main", kind: "centsExact", primary: true, value: (r) => r.closing_cents },
  { id: "required", label: "Required", group: "Detail", kind: "centsExact", value: (r) => r.required_cents },
  { id: "left", label: "Months left", group: "Detail", kind: "count", value: (r) => r.months_left },
];

const WORKED_OUT: Record<string, string> = {
  rent: "Rent", management: "Property manager", letting: "Letting and renewals", land_tax: "Land tax", bank_fees: "Bank fees",
  interest: "Loan interest", principal: "Loan principal", lump_sum: "Lump sums", net: "Net",
};

/** The name of a line in the ledger: the user's own label, or one of the lines the calculator works out. */
export const lineLabel = (id: string, lines: { id: string; label: string }[]) =>
  lines.find((line) => line.id === id)?.label ?? WORKED_OUT[id] ?? id;

/** The cost lines that have any money in them, in the order they were entered. */
export const costsUsed = (months: Months, lines: { id: string; label: string }[]) =>
  Object.keys(months.costs).map((name) => name.replace(/_cents$/, "")).map((id) => ({ id, label: lineLabel(id, lines) }));
