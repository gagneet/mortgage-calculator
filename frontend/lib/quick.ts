// @featuretrace:property-analysis — the few answers the reality check asks for, kept in the ordinary saved property
// Layer: frontend
// Data flow: Sentence -> quick edits -> AnalysisRequest -> analyse()
// Related: frontend/components/Sentence.tsx, frontend/components/views/RealityView.tsx
import type { AnalysisRequest, CostLine, Loan } from "./api";
import { addMonths, daysBefore } from "./dates";
import { newLoan } from "./defaults";

const TERM = 360;
const LONGEST = 600; // the API's longest loan

// What the sentence sets or carries over. Anything else on a loan was entered under All details, and the sentence would lose it.
const HELD = new Set<keyof Loan>(["amount_cents", "annual_rate", "start_date", "fees_cents", "bank_fee_monthly_cents", "repayment_mode", "repayment_cents", "statement"]);

/** Whether the property holds more than the sentence does, so the sentence only reads it back. `started` is whether a repayment has been made. */
export function isDetailed({ loans: [loan, ...rest], income, purchase }: AnalysisRequest, started: boolean): boolean {
  // asOwner() gives a loan that has run for more than 29 years a longer term.
  const plain = { ...newLoan(loan.amount_cents, loan.start_date), term_months: loan.statement && loan.term_months > TERM ? loan.term_months : TERM };
  const more = (Object.keys(plain) as (keyof Loan)[]).some((key) => !HELD.has(key) && JSON.stringify(loan[key]) !== JSON.stringify(plain[key]));
  if (rest.length || income.rent_changes.length || (loan.statement?.rows.length ?? 0) > 0) return true;
  if (!started && loan.statement === null) return false; // a buyer's answers change single fields, so nothing is lost
  const told = loan.repayment_mode === "hold" && loan.repayment_cents > 0;
  return more || !told || purchase.first_rented_date !== null || (purchase.contract_date !== null && purchase.contract_date !== purchase.settlement_date);
}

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

/** Read the four answers back from a saved property. An answer from an earlier day has been paid down since, to `balance_cents`. */
export const owningOf = ({ loans: [loan], purchase }: AnalysisRequest, today: string, balance_cents: number): Owning => ({
  bought: purchase.settlement_date,
  owed_cents: loan.statement?.opened === today ? loan.statement.opening_cents : loan.statement || loan.start_date < today ? balance_cents : loan.amount_cents,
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
  while (made < LONGEST - 12 && addMonths(last, -made) > answers.bought) made += 1;
  // A year is always left to run, so the first repayment follows the purchase however long ago that was.
  const term = Math.max(TERM, made + 12);
  const start = made ? addMonths(last, 1 - made) : addMonths(answers.bought, 1);
  const monthly = answers.rate / 12;
  const left = monthly ? (1 - (1 + monthly) ** -(term - made)) / (1 - (1 + monthly) ** -term) : 1 - made / term;
  const old = inputs.loans[0];
  return {
    ...inputs,
    purchase: { ...inputs.purchase, settlement_date: answers.bought, contract_date: answers.bought, first_rented_date: null },
    loans: [{
      ...newLoan(Math.round(answers.owed_cents / left), start), term_months: term, annual_rate: answers.rate, fees_cents: old.fees_cents, bank_fee_monthly_cents: old.bank_fee_monthly_cents,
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
