// @featuretrace:property-analysis — the few answers the reality check asks for, kept in the ordinary saved property
// Layer: frontend
// Data flow: Sentence -> quick edits -> AnalysisRequest -> analyse()
// Related: frontend/components/Sentence.tsx, frontend/components/views/RealityView.tsx
import type { AnalysisRequest, CostLine } from "./api";
import { addMonths, daysBefore } from "./dates";
import { newLoan } from "./defaults";

const TERM = 360;

/** Whether the owner has entered more than the sentence holds, so the sentence only reads it back. */
export const isDetailed = ({ loans, income }: AnalysisRequest): boolean =>
  loans.length > 1 || loans[0].rate_changes.length > 0 || loans[0].lump_sums.length > 0 || (loans[0].statement?.rows.length ?? 0) > 0 || income.rent_changes.length > 0;

/** What goes in from the buyer's own pocket towards the price. */
export const depositOf = ({ property, loans }: AnalysisRequest): number => property.price_cents - loans.reduce((sum, loan) => sum + loan.amount_cents, 0);

/** Keep the deposit the same when the price changes, and never borrow less than nothing. */
export function withPrice(inputs: AnalysisRequest, price_cents: number, deposit_cents: number): AnalysisRequest {
  const [loan, ...rest] = inputs.loans;
  return { ...inputs, property: { ...inputs.property, price_cents }, loans: [{ ...loan, amount_cents: Math.max(0, price_cents - deposit_cents) }, ...rest] };
}

/** What someone who already owns the property tells us about the loan. */
export interface Owning {
  bought: string;
  owed_cents: number;
  rate: number;
  pay_cents: number;
}

/** Read the four answers back from a saved property. */
export const owningOf = ({ loans: [loan], purchase }: AnalysisRequest): Owning => ({
  bought: purchase.settlement_date,
  owed_cents: loan.statement?.opening_cents ?? loan.amount_cents,
  rate: loan.annual_rate,
  pay_cents: loan.repayment_cents,
});

/**
 * An owner's loan from what is owed today. The first amount borrowed isn't asked for: it's worked back from the balance,
 * so no extra payments are claimed that nobody told us about.
 */
export function asOwner(inputs: AnalysisRequest, answers: Owning, today: string): AnalysisRequest {
  // The repayment day isn't asked for. Two weeks ago is never today, so today's balance is after a whole repayment.
  const last = daysBefore(today, 14);
  let made = 0;
  while (made < TERM - 12 && addMonths(last, -made) > answers.bought) made += 1;
  const start = made ? addMonths(last, 1 - made) : addMonths(answers.bought, 1);
  const monthly = answers.rate / 12;
  const left = monthly ? (1 - (1 + monthly) ** -(TERM - made)) / (1 - (1 + monthly) ** -TERM) : 1 - made / TERM;
  const old = inputs.loans[0];
  return {
    ...inputs,
    purchase: { ...inputs.purchase, settlement_date: answers.bought, contract_date: answers.bought, first_rented_date: null },
    loans: [{
      ...newLoan(Math.round(answers.owed_cents / left), start), annual_rate: answers.rate, bank_fee_monthly_cents: old.bank_fee_monthly_cents,
      repayment_mode: "hold", repayment_cents: answers.pay_cents,
      statement: made ? { opened: today, opening_cents: answers.owed_cents, rows: [] } : null,
    }],
  };
}

/** Back to looking at a property: nothing borrowed yet, bought today. */
export function asBuyer(inputs: AnalysisRequest, today: string): AnalysisRequest {
  const { price_cents } = inputs.property;
  const old = inputs.loans[0];
  return {
    ...inputs,
    purchase: { ...inputs.purchase, settlement_date: today, contract_date: today, first_rented_date: null },
    loans: [{ ...newLoan(Math.round(price_cents * 0.8), addMonths(today, 1)), annual_rate: old.annual_rate, fees_cents: old.fees_cents, bank_fee_monthly_cents: old.bank_fee_monthly_cents }],
  };
}

/** Whether a cost is still the typical amount, so the page can say so. */
export const isTypical = (line: CostLine | undefined, typical: number | undefined): boolean =>
  line !== undefined && line.amount_cents === typical && !line.bills.length && !line.changes.length && !Object.keys(line.actuals).length;
