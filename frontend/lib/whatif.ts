// @featuretrace:property-analysis — a trial of rates and payments on top of a saved property
// Layer: frontend
// Data flow: AnalysisRequest, Trial -> withTrial() -> analyse()
// Related: frontend/components/views/WhatIfView.tsx
import type { Analysis, AnalysisRequest } from "./api";

/** Guesses, kept apart from the saved property. Zero means no change. */
export interface Trial {
  rates: { date: string; rate: number }[];
  pay_cents: number;
  once_cents: number;
}

/** A trial that changes nothing. */
export const NO_TRIAL: Trial = { rates: [], pay_cents: 0, once_cents: 0 };

/** The saved property with the trial added. A split loan shares the payments by what was borrowed, and a new rate applies to every part. */
export function withTrial(inputs: AnalysisRequest, trial: Trial, from: string): AnalysisRequest {
  const total = inputs.loans.reduce((sum, loan) => sum + loan.amount_cents, 0) || 1;
  return {
    ...inputs,
    loans: inputs.loans.map((loan) => {
      const share = loan.amount_cents / total;
      const day = from < loan.start_date ? loan.start_date : from;
      return {
        ...loan,
        rate_changes: [...loan.rate_changes, ...trial.rates],
        pay_changes: trial.pay_cents ? [...loan.pay_changes, { date: day, amount_cents: Math.round(trial.pay_cents * share) }] : loan.pay_changes,
        lump_sums: trial.once_cents ? [...loan.lump_sums, { date: day, amount_cents: Math.round(trial.once_cents * share) }] : loan.lump_sums,
      };
    }),
  };
}

/** Interest still to come, from the next repayment. */
export const interestFromNow = ({ months, as_of }: Analysis): number =>
  months.interest_cents.slice(as_of.started ? as_of.month : 0).reduce((sum, cents) => sum + cents, 0);

/** Repayments still to make before the loan is gone. */
export const monthsFromNow = ({ months, as_of }: Analysis): number =>
  months.interest_cents.slice(as_of.started ? as_of.month : 0).filter((cents, k, all) => cents > 0 || months.principal_cents[months.principal_cents.length - all.length + k] > 0).length;

/** The share of a dollar of this year's result that tax takes or gives back. Zero when losses have to wait. */
export function taxShare({ tax_years, as_of }: Analysis): number {
  const row = tax_years.find((each) => each.tax_year === as_of.tax_year) ?? tax_years[0];
  return row.taxable_cents ? Math.min(0.6, Math.max(0, row.tax_cents / row.taxable_cents)) : 0;
}
