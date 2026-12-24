// @featuretrace:property-analysis — a trial of rates and payments on top of a saved property
// Layer: frontend
// Data flow: AnalysisRequest, Trial -> withTrial() -> analyse()
// Related: frontend/components/views/WhatIfView.tsx
import type { Analysis, AnalysisRequest, FinishRow } from "./api";
import { addMonths } from "./dates";

/** Guesses, kept apart from the saved property. Zero means no change. */
export interface Trial {
  rates: { date: string; rate: number }[];
  pay_cents: number;
  once_cents: number;
}

/** A trial that changes nothing. */
export const NO_TRIAL: Trial = { rates: [], pay_cents: 0, once_cents: 0 };

/** The loan month a day belongs to: the first repayment on or after it, counted from 1. */
function loanMonth(day: string, start: string): number {
  const [year, month] = day.split("-").map(Number), [firstYear, firstMonth] = start.split("-").map(Number);
  const near = Math.max(0, (year - firstYear) * 12 + month - firstMonth);
  return day > addMonths(start, near) ? near + 2 : near + 1;
}

/** The saved property with the trial added. A split loan shares the payments by what was borrowed, and a new rate applies to every part. */
export function withTrial(inputs: AnalysisRequest, trial: Trial, from: string): AnalysisRequest {
  const total = inputs.loans.reduce((sum, loan) => sum + loan.amount_cents, 0) || 1;
  return {
    ...inputs,
    loans: inputs.loans.map((loan) => {
      const share = loan.amount_cents / total;
      const day = from < loan.start_date ? loan.start_date : from;
      // The payment is an average month. Half a month each fortnight comes to 13 months' worth a year, so the engine gets a 13th less.
      const usual = loan.frequency !== "monthly" && loan.accelerated ? 12 / 13 : 1;
      // With monthly interest a loan month has one rate, and the trial's is the one being asked about.
      const tried = new Set(trial.rates.map((each) => loanMonth(each.date, loan.start_date)));
      const single = loan.interest_basis === "monthly" && loan.frequency === "monthly";
      const planned = loan.rate_changes.filter((each) => !single || !tried.has(loanMonth(each.date, loan.start_date)));
      return {
        ...loan,
        rate_changes: [...planned, ...trial.rates],
        pay_changes: trial.pay_cents ? [...loan.pay_changes, { date: day, amount_cents: Math.round(trial.pay_cents * share * usual) }] : loan.pay_changes,
        lump_sums: trial.once_cents ? [...loan.lump_sums, { date: day, amount_cents: Math.round(trial.once_cents * share) }] : loan.lump_sums,
      };
    }),
  };
}

/** Interest still to come, from the next repayment. */
export const interestFromNow = ({ months, as_of }: Analysis): number =>
  months.interest_cents.slice(as_of.started ? as_of.month : 0).reduce((sum, cents) => sum + cents, 0);

/** Finish dates measured against what is paid today and the interest if nothing changes, not against the trial's own payment. */
export const againstNow = (rows: FinishRow[], paying_cents: number, unchanged_cents: number): FinishRow[] =>
  rows.map((row) => ({ ...row, extra_cents: row.monthly_cents - paying_cents, interest_saved_cents: unchanged_cents - row.interest_cents }));

/** Repayments still to make before the loan is gone. */
export const monthsFromNow = ({ months, as_of }: Analysis): number =>
  months.interest_cents.slice(as_of.started ? as_of.month : 0).filter((cents, k, all) => cents > 0 || months.principal_cents[months.principal_cents.length - all.length + k] > 0).length;

/** The share of a dollar of this year's result that tax takes or gives back. Zero when losses have to wait. */
export function taxShare({ tax_years, as_of }: Analysis): number {
  const row = tax_years.find((each) => each.tax_year === as_of.tax_year) ?? tax_years[0];
  return row.taxable_cents ? Math.min(0.6, Math.max(0, row.tax_cents / row.taxable_cents)) : 0;
}
