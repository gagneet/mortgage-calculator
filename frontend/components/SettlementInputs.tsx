// @featuretrace:property-analysis — the settlement statement, entered once and checked
// Layer: frontend
// Data flow: form fields -> balanceDue(), buyingCosts() -> onChange() -> AnalysisRequest
// Related: frontend/components/InputPanel.tsx, frontend/lib/settlement.ts
"use client";

import type { AnalysisRequest, Settlement } from "@/lib/api";
import { dollarsAndCents } from "@/lib/format";
import { balanceDue, buyingCosts, newSettlement } from "@/lib/settlement";
import { DateBox, EditableTable, NumberBox, NumberField } from "./Fields";

const LINES: { key: Exclude<keyof Settlement, "deposits">; label: string; hint?: string; signed?: boolean }[] = [
  { key: "rates_cents", label: "Council rates adjustment", signed: true, hint: "Use a minus sign for an adjustment in your favour." },
  { key: "water_cents", label: "Water adjustment", signed: true },
  { key: "strata_cents", label: "Strata adjustment", signed: true },
  { key: "certificate_cents", label: "Certificates" },
  { key: "platform_cents", label: "Settlement platform fee", hint: "Often listed among the adjustments, such as PEXA." },
  { key: "changes_cents", label: "Changes to the build" },
  { key: "allowance_cents", label: "Seller's allowance", hint: "Money off, such as a rebate." },
  { key: "balance_due_cents", label: "Balance due on the statement" },
];

/** The lines of a settlement statement, with a check that they add up. */
export default function SettlementInputs({ inputs, onChange }: { inputs: AnalysisRequest; onChange: (inputs: AnalysisRequest) => void }) {
  const { settlement, property, purchase } = inputs;
  const store = (next: Settlement | null) => onChange({ ...inputs, settlement: next });
  if (!settlement) {
    return <button type="button" className="text-button" onClick={() => store(newSettlement(property.price_cents))}>Enter my settlement statement</button>;
  }
  const set = (change: Partial<Settlement>) => store({ ...settlement, ...change });
  const { deposits } = settlement;
  const setDeposit = (index: number, change: Partial<Settlement["deposits"][number]>) => set({ deposits: deposits.map((part, i) => (i === index ? { ...part, ...change } : part)) });
  const apart = settlement.balance_due_cents - balanceDue(settlement);
  const costs = buyingCosts(settlement);
  const used = property.price_cents === settlement.price_cents && Object.entries(costs).every(([key, cents]) => purchase[key as keyof typeof costs] === cents);
  return (
    <fieldset className="space-y-4 border-l-2 border-white/25 pl-3">
      <legend className="font-semibold">From my settlement statement</legend>
      <NumberField label="Price on the statement" cents value={settlement.price_cents} min={50_000} max={100_000_000} onChange={(price_cents) => set({ price_cents })} />
      <EditableTable caption="Deposit paid" head={["Date", "Amount"]} rows={deposits} max={10}
        cells={(part, index) => [
          <DateBox key="d" label="Date the deposit was paid" className="w-36" value={part.date} max={purchase.settlement_date} onChange={(date) => setDeposit(index, { date })} />,
          <NumberBox key="a" label="Deposit amount" className="w-28" cents limit={100_000_000} value={part.amount_cents} onChange={(amount_cents) => setDeposit(index, { amount_cents })} />,
        ]}
        onRemove={(index) => set({ deposits: deposits.filter((_, i) => i !== index) })}
        addLabel={deposits.length ? "Add another part of the deposit" : "Add the deposit"}
        onAdd={() => set({ deposits: [...deposits, { date: purchase.contract_date, amount_cents: 0 }] })} />
      {LINES.map(({ key, label, hint, signed }) => (
        <NumberField key={key} label={label} hint={hint} cents value={settlement[key]} min={signed ? -1_000_000 : 0} max={key === "balance_due_cents" ? 100_000_000 : 1_000_000}
          onChange={(cents) => set({ [key]: cents })} />
      ))}
      <p role="status" className={apart ? "border-l-4 border-[#ff9c8c] bg-white/10 px-3 py-2" : "hint"}>
        {apart
          ? `These lines give ${dollarsAndCents(balanceDue(settlement))}. The statement is ${dollarsAndCents(Math.abs(apart))} ${apart > 0 ? "more" : "less"}, so a line may be missing or entered twice.`
          : "The lines add up to the balance due."}
      </p>
      {used ? <p className="hint">These amounts are in use below.</p> : (
        <button type="button" className="action" onClick={() => onChange({ ...inputs, property: { ...property, price_cents: settlement.price_cents }, purchase: { ...purchase, ...costs } })}>
          Use these amounts
        </button>
      )}
      <p className="hint">
        This replaces the price, searches, adjustments, building work and rebate below. Stamp duty, title transfer and mortgage registration aren&apos;t part of the balance due, so enter each once in its own box.
      </p>
      <button type="button" className="text-button" onClick={() => store(null)}>Remove the statement</button>
    </fieldset>
  );
}
