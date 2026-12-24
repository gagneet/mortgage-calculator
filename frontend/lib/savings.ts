// @featuretrace:property-analysis — whether the deposit is ready by settlement
// Layer: frontend
// Data flow: savings and payments -> savingsPlan() -> DepositPlan
// Related: frontend/components/views/DepositPlan.tsx
import { addMonths } from "./dates";

/** One amount due on a day. */
export interface Payment {
  date: string;
  amount_cents: number;
  label: string;
}

/** A month end or a payment, with the balance after it. */
export interface PlanRow {
  date: string;
  label: string;
  change_cents: number;
  balance_cents: number;
}

/** What the plan says, in cents. */
export interface Plan {
  rows: PlanRow[];
  end_cents: number;
  /** The most the balance falls below zero. */
  shortfall_cents: number;
  short_on: string | null;
  /** The saving that covers every payment, or null when one is due before the first month is up. */
  monthly_needed_cents: number | null;
}

/** Run one savings balance through every payment in date order. Interest is added monthly. */
export function savingsPlan(start: string, saved_cents: number, monthly_cents: number, annual_rate: number, payments: Payment[]): Plan {
  const due = [...payments].filter((p) => p.amount_cents > 0).sort((a, b) => a.date.localeCompare(b.date));
  const rate = annual_rate / 12;
  const rows: PlanRow[] = [{ date: start, label: "Today", change_cents: saved_cents, balance_cents: saved_cents }];
  let balance = saved_cents;
  let shortfall = 0;
  let short_on: string | null = null;
  let needed: number | null = 0;
  let paidBefore = 0; // earlier payments, grown to the current month
  const pay = (payment: Payment, month: number) => {
    balance -= payment.amount_cents;
    rows.push({ date: payment.date, label: payment.label, change_cents: -payment.amount_cents, balance_cents: balance });
    if (balance < 0) short_on ??= payment.date;
    shortfall = Math.max(shortfall, -balance);
    paidBefore += payment.amount_cents;
    // Solve saved·g + monthly·(g - 1)/r = everything paid by now, for this payment.
    const growth = (1 + rate) ** month;
    const gap = paidBefore - saved_cents * growth;
    if (gap <= 0) return;
    if (month === 0) needed = null;
    else if (needed !== null) needed = Math.max(needed, gap / (rate ? (growth - 1) / rate : month));
  };
  let month = 0;
  for (const payment of due) {
    while (month < 600 && addMonths(start, month + 1) <= payment.date) {
      month += 1;
      const interest = Math.round(Math.max(0, balance) * rate);
      balance += interest + monthly_cents;
      paidBefore *= 1 + rate;
      rows.push({ date: addMonths(start, month), label: "Saved", change_cents: interest + monthly_cents, balance_cents: balance });
    }
    pay(payment, month);
  }
  return {
    rows, end_cents: balance, shortfall_cents: shortfall, short_on,
    monthly_needed_cents: needed === null ? null : Math.ceil(needed / 100) * 100,
  };
}
