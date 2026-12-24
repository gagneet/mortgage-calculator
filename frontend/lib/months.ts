// @featuretrace:property-analysis — cut the monthly ledger into rows and tax years
// Layer: frontend
// Data flow: Analysis.months -> rowsOf(), monthTable() -> LoanView, CostsView
// Related: backend/app/calculations/ledger.py, frontend/components/views/CostsView.tsx
import type { Months } from "./api";
import { daysBetween } from "./dates";

/** One month as an object, for tables. */
export interface MonthRow {
  start: string;
  date: string;
  tax_year: number;
  annual_rate: number;
  opening_cents: number;
  interest_cents: number;
  principal_cents: number;
  payment_cents: number;
  lump_sum_cents: number;
  required_cents: number;
  closing_cents: number;
  days: number;
  months_left: number;
  actual: boolean;
}

/** Every month that has a loan balance or a repayment. */
export function rowsOf(months: Months): MonthRow[] {
  const length = months.closing_cents.reduce((last, cents, k) => (cents || months.interest_cents[k] || months.principal_cents[k] || months.lump_sum_cents[k] ? k + 1 : last), 0);
  return months.date.slice(0, length).map((date, k) => ({
    start: months.start[k],
    date,
    tax_year: months.tax_year[k],
    annual_rate: months.annual_rate[k],
    opening_cents: months.closing_cents[k] + months.principal_cents[k] + months.lump_sum_cents[k],
    interest_cents: months.interest_cents[k],
    principal_cents: months.principal_cents[k],
    payment_cents: months.interest_cents[k] + months.principal_cents[k],
    lump_sum_cents: months.lump_sum_cents[k],
    required_cents: months.required_cents[k],
    closing_cents: months.closing_cents[k],
    days: daysBetween(k ? months.date[k - 1] : months.start[0], date),
    months_left: length - k - 1,
    actual: k < months.actual_months,
  }));
}

/** One line of the month table. Money out is negative. */
export interface MonthLine {
  id: string;
  cents: number[];
  total: number;
  /** Over the months owned, which isn't always twelve. */
  average: number;
}

const line = (id: string, cents: number[]): MonthLine => {
  const total = cents.reduce((sum, value) => sum + value, 0);
  return { id, cents, total, average: cents.length ? Math.round(total / cents.length) : 0 };
};

/** Rent, each cost, interest, principal and lump sums for one tax year, with the net of them all. */
export function monthTable(months: Months, taxYear: number): { starts: string[]; lines: MonthLine[]; net: MonthLine } {
  const at = months.tax_year.flatMap((year, k) => (year === taxYear ? [k] : []));
  const cut = (values: number[], sign: 1 | -1) => at.map((k) => values[k] * sign || 0);
  const lines = [
    line("rent", cut(months.rent_cents, 1)),
    ...Object.entries(months.costs).map(([name, values]) => line(name.replace(/_cents$/, ""), cut(values, -1))),
    line("interest", cut(months.interest_cents, -1)),
    line("principal", cut(months.principal_cents, -1)),
    line("lump_sum", cut(months.lump_sum_cents, -1)),
  ];
  return { starts: at.map((k) => months.start[k]), lines, net: line("net", at.map((_, i) => lines.reduce((sum, each) => sum + each.cents[i], 0))) };
}
