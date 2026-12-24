// @featuretrace:property-analysis — savings against what is due before settlement
// Layer: frontend
// Data flow: savings and payments -> savingsPlan() -> DepositPlan
// Related: frontend/lib/savings.ts, frontend/components/views/CompareView.tsx
"use client";

import { useState } from "react";
import type { Analysis, AnalysisRequest } from "@/lib/api";
import { addMonths, today } from "@/lib/dates";
import { dollars, monthName } from "@/lib/format";
import { savingsPlan, type Payment, type PlanRow } from "@/lib/savings";
import { store, stored } from "@/lib/scenarios";
import { SavingsChart } from "../Charts";
import { DateBox, EditableTable, NumberBox, NumberField, RateField } from "../Fields";
import ReportTable from "../ReportTable";

interface Saved { saved: number; equity: number; monthly: number; rate: number; payments: Payment[] }
const KEY = "property-calculator.deposit";

/** Whether the money is there on each date it's due. Several purchases can draw on the same savings. */
export default function DepositPlan({ analysis, inputs }: { analysis: Analysis; inputs: AnalysisRequest }) {
  const now = today();
  const settlement = inputs.purchase.settlement_date > now ? inputs.purchase.settlement_date : addMonths(now, 6);
  const needed = analysis.cash_needed_cents;
  const exchange = Math.min(needed, Math.round(inputs.property.price_cents * 0.05));
  const staged = (name: string): Payment[] => [
    { date: addMonths(now, 1), amount_cents: exchange, label: `${name}, 5% on exchange` },
    { date: settlement, amount_cents: needed - exchange, label: `${name}, settlement` },
  ];
  const [plan, setPlan] = useState<Saved>(() => stored<Saved | null>(KEY, null) ?? { saved: 5_000_000, equity: 0, monthly: 200_000, rate: inputs.sale.savings_rate, payments: staged("This property") });
  const set = (change: Partial<Saved>) => {
    const next = { ...plan, ...change };
    setPlan(next);
    store(KEY, next);
  };
  const { payments } = plan;
  const setPayment = (index: number, change: Partial<Payment>) => set({ payments: payments.map((each, i) => (i === index ? { ...each, ...change } : each)) });
  const result = savingsPlan(now, plan.saved + plan.equity, plan.monthly, plan.rate, payments);

  return (
    <div className="space-y-8">
      <p className="max-w-[62ch] text-lg">
        {result.short_on
          ? `You're ${dollars(result.shortfall_cents)} short, first in ${monthName(result.short_on)}. ${result.monthly_needed_cents === null ? "A payment is due before saving can cover it." : `Saving ${dollars(result.monthly_needed_cents)} a month closes the gap.`}`
          : `Every payment is covered, with ${dollars(result.end_cents)} left after the last one.`}
      </p>
      <div className="max-w-md space-y-4">
        <NumberField label="Savings now" cents value={plan.saved} max={100_000_000} onChange={(saved) => set({ saved })} />
        <NumberField label="Equity you'll release" cents value={plan.equity} max={100_000_000} onChange={(equity) => set({ equity })} hint="Counted as cash from today. Interest on it isn't included." />
        <NumberField label="Saved each month" cents value={plan.monthly} max={1_000_000} onChange={(monthly) => set({ monthly })} />
        <RateField label="Savings rate" value={plan.rate} max={20} onChange={(rate) => set({ rate })} />
      </div>
      <div className="max-w-2xl">
        <EditableTable caption="Payments due" head={["Date", "Amount", "For"]} rows={payments} max={20}
          cells={(row, index) => [
            <DateBox key="d" label="Payment date" className="w-40" min={now} value={row.date} onChange={(date) => setPayment(index, { date })} />,
            <NumberBox key="a" label="Payment amount" cents limit={100_000_000} value={row.amount_cents} onChange={(amount_cents) => setPayment(index, { amount_cents })} />,
            <input key="l" aria-label="What it's for" className="field-box w-full min-w-40" maxLength={80} value={row.label} onChange={(event) => setPayment(index, { label: event.target.value })} />,
          ]}
          onRemove={(index) => set({ payments: payments.filter((_, i) => i !== index) })}
          addLabel="Add a payment" onAdd={() => set({ payments: [...payments, { date: settlement, amount_cents: 0, label: "Another payment" }] })} />
        <button type="button" className="text-button" onClick={() => set({ payments: [...payments, ...staged("The open property")] })}>
          Add the open property, {dollars(needed)} in two payments
        </button>
      </div>
      <SavingsChart rows={result.rows} />
      <ReportTable<PlanRow> id="deposit-plan" caption="Savings month by month" rows={result.rows} columns={[
        { id: "date", label: "Date", group: "Main", kind: "date", value: (r) => r.date },
        { id: "label", label: "What", group: "Main", kind: "text", value: (r) => r.label },
        { id: "change", label: "In or out", group: "Main", kind: "cents", signed: true, primary: true, value: (r) => r.change_cents },
        { id: "balance", label: "Balance", group: "Main", kind: "cents", signed: true, primary: true, value: (r) => r.balance_cents },
      ]} />
    </div>
  );
}
