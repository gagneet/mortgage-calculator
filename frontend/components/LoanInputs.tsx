// @featuretrace:property-analysis — the loan's inputs, for one part of it
// Layer: frontend
// Data flow: form fields -> onChange() -> AnalysisRequest.loans
// Related: frontend/components/InputPanel.tsx, frontend/components/Fields.tsx
"use client";

import { useState } from "react";
import type { Loan, LumpSum, Minimum, Options, RateChange } from "@/lib/api";
import { addMonths, repaymentDate, today } from "@/lib/dates";
import { dollars, dollarsAndCents, monthName, percent } from "@/lib/format";
import { CheckField, DateBox, EditableTable, NumberBox, NumberField, RateField, SelectField } from "./Fields";

const TERMS = [10, 15, 20, 25, 28, 30, 35, 40];
const byDate = <T extends { date: string }>(rows: T[]) => [...rows].sort((a, b) => a.date.localeCompare(b.date));
const round = (rate: number) => Math.round(rate * 1e6) / 1e6;

/** Rate changes by date. Typing the change fills the new rate, and the reverse. */
function RateChanges({ loan, options, settled, onChange }: { loan: Loan; options: Options; settled: string; onChange: (rows: RateChange[]) => void }) {
  const [margin, setMargin] = useState(0.0215);
  const rows = loan.rate_changes;
  const before = (index: number) => {
    const earlier = byDate(rows).filter((row) => row.date < rows[index].date);
    return earlier.length ? earlier[earlier.length - 1].rate : loan.annual_rate;
  };
  const daily = loan.interest_basis === "daily" || loan.frequency !== "monthly";
  const set = (index: number, change: Partial<RateChange>) => onChange(rows.map((row, i) => (i === index ? { ...row, ...change } : row)));
  const cash = options.reference.cash_rate;
  const history = cash.rows.filter((row) => row.date > settled && row.date <= today());

  return (
    <div onBlur={() => onChange(byDate(rows))}>
      <EditableTable
        caption="Rate changes"
        head={["From", "Change", "New rate"]}
        rows={rows}
        cells={(row, index) => [
          <DateBox key="d" label="Rate change date" className="w-36" value={row.date} onChange={(date) => set(index, { date })} />,
          <NumberBox key="c" label="Change in rate" className="w-20" suffix="%" min={-20} limit={20} value={Math.round((row.rate - before(index)) * 1e4) / 100}
            onChange={(step) => set(index, { rate: Math.max(0, round(before(index) + step / 100)) })} />,
          <NumberBox key="r" label="New rate" className="w-20" suffix="%" limit={30} value={Math.round(row.rate * 1e4) / 100} onChange={(rate) => set(index, { rate: round(rate / 100) })} />,
        ]}
        problem={(row, index) => {
          const same = rows.some((other, i) => i !== index && (daily ? other.date === row.date : repaymentDate(loan.start_date, other.date) === repaymentDate(loan.start_date, row.date)));
          return same ? `Two changes fall in ${monthName(repaymentDate(loan.start_date, row.date))}. Change one of the dates.` : null;
        }}
        note={(row) => (daily ? null : `Applies from the repayment in ${monthName(repaymentDate(loan.start_date, row.date))}`)}
        onRemove={(index) => onChange(rows.filter((_, i) => i !== index))}
        addLabel="Add a rate change"
        onAdd={() => {
          const last = byDate(rows)[rows.length - 1];
          onChange([...rows, { date: addMonths(last?.date ?? loan.start_date, 12), rate: Math.min(0.3, round((last?.rate ?? loan.annual_rate) + 0.0025)) }]);
        }}
      />
      {history.length > 0 && (
        <details className="mt-2">
          <summary className="cursor-pointer text-[0.9375rem]">Fill from the cash rate</summary>
          <div className="space-y-3 pt-3">
            <RateField label="Your margin over the cash rate" value={margin} onChange={setMargin} max={6} limit={15} />
            <button type="button" className="text-button" onClick={() => onChange(history.map((row) => ({ date: row.date, rate: round(row.rate + margin) })).slice(-50))}>
              Replace the changes with {history.length} since settlement
            </button>
            <p className="hint">
              From the <a className="underline" href={cash.source} target="_blank" rel="noreferrer">Reserve Bank</a>, checked {cash.checked}. Your lender may
              have used other dates, so check them.
            </p>
          </div>
        </details>
      )}
    </div>
  );
}

function LumpSums({ loan, onChange }: { loan: Loan; onChange: (rows: LumpSum[]) => void }) {
  const rows = loan.lump_sums;
  const set = (index: number, change: Partial<LumpSum>) => onChange(rows.map((row, i) => (i === index ? { ...row, ...change } : row)));
  const total = rows.reduce((sum, row) => sum + row.amount_cents, 0);
  return (
    <div>
      <EditableTable
        caption="Lump sums and redraws"
        head={["Date", "Amount", "What"]}
        rows={rows}
        max={100}
        cells={(row, index) => [
          <DateBox key="d" label="Lump sum date" className="w-36" value={row.date} onChange={(date) => set(index, { date })} />,
          <NumberBox key="a" label="Lump sum amount" className="w-28" cents limit={100_000_000} value={Math.abs(row.amount_cents)}
            onChange={(cents) => set(index, { amount_cents: row.amount_cents < 0 ? -cents : cents })} />,
          <select key="k" aria-label="Paid in or redrawn" className="field-box" value={row.amount_cents < 0 ? "out" : "in"}
            onChange={(event) => set(index, { amount_cents: Math.abs(row.amount_cents) * (event.target.value === "out" ? -1 : 1) })}>
            <option value="in">Paid in</option>
            <option value="out">Redrawn</option>
          </select>,
        ]}
        onRemove={(index) => onChange(rows.filter((_, i) => i !== index))}
        addLabel="Add a lump sum or redraw"
        onAdd={() => onChange([...rows, { date: addMonths(loan.start_date, 5), amount_cents: 1_000_000 }])}
      />
      {rows.length > 0 && <p className="hint">Net {dollars(total)} paid in. A redraw can&apos;t take the loan above its scheduled balance.</p>}
      {rows.some((row) => row.amount_cents < 0) && (
        <p className="hint">Interest on money redrawn for private spending can&apos;t be deducted. The tax figures here don&apos;t take that out.</p>
      )}
    </div>
  );
}

function Minimums({ loan, onChange }: { loan: Loan; onChange: (rows: Minimum[]) => void }) {
  const rows = loan.minimums;
  const set = (index: number, change: Partial<Minimum>) => onChange(rows.map((row, i) => (i === index ? { ...row, ...change } : row)));
  return (
    <div className="space-y-1.5">
      <EditableTable caption="Minimums from your lender" head={["From", "A month"]} rows={rows}
        cells={(row, index) => [
          <DateBox key="d" label="Date the minimum starts" className="w-36" value={row.date} onChange={(date) => set(index, { date })} />,
          <NumberBox key="a" label="Minimum a month" className="w-32" cents min={0.01} limit={1_000_000} value={row.amount_cents} onChange={(amount_cents) => set(index, { amount_cents })} />,
        ]}
        onRemove={(index) => onChange(rows.filter((_, i) => i !== index))}
        addLabel="Add a minimum your lender gave you"
        onAdd={() => onChange([...rows, { date: today() < loan.start_date ? loan.start_date : today(), amount_cents: 300_000 }])} />
      <p className="hint">Used in place of the estimate from that date, until the next rate change.</p>
    </div>
  );
}

interface Props {
  loan: Loan;
  options: Options;
  priceCents: number;
  settled: string;
  requiredCents?: number;
  /** Today's rate, when the loan has started. */
  rateNow?: number;
  onChange: (change: Partial<Loan>) => void;
}

/** Amount, rate and repayments first. Everything else is under "More loan options". */
export default function LoanInputs({ loan, options, priceCents, settled, requiredCents, rateNow, onChange }: Props) {
  const terms = [...new Set([...TERMS.map((years) => years * 12), loan.term_months])].sort((a, b) => a - b);
  const falls = loan.rate_changes.length > 0 || loan.repayment_mode === "hold";
  return (
    <div className="space-y-5">
      <NumberField label="Loan amount" cents value={loan.amount_cents} onChange={(amount_cents) => onChange({ amount_cents })} max={100_000_000}
        hint={`${percent(loan.amount_cents / priceCents, 0)} of the price. Leave out insurance the lender adds.`} />
      <RateField label="Interest rate" value={loan.annual_rate} onChange={(annual_rate) => onChange({ annual_rate })} max={12} limit={30} step={0.05} slider
        hint={rateNow !== undefined && Math.abs(rateNow - loan.annual_rate) > 1e-6 ? `The rate at the start. It's ${percent(rateNow)} now, from your rate changes and bank statement.` : undefined} />
      <SelectField label="Loan term" value={loan.term_months} options={terms.map((months) => ({ value: months, label: months % 12 ? `${months} months` : `${months / 12} years` }))}
        onChange={(term_months) => onChange({ term_months, interest_only_months: Math.min(loan.interest_only_months, term_months - 12) })} />
      <SelectField label="Interest-only period" value={loan.interest_only_months}
        options={[...new Set([0, 12, 24, 36, 48, 60, 84, 120, loan.interest_only_months])].filter((m) => m < loan.term_months).sort((a, b) => a - b)
          .map((months) => ({ value: months, label: months ? `${months / 12} ${months === 12 ? "year" : "years"}` : "None" }))}
        onChange={(interest_only_months) => onChange({ interest_only_months })} />
      <NumberField label="Extra repayment each month" cents value={loan.extra_monthly_cents} onChange={(extra_monthly_cents) => onChange({ extra_monthly_cents })} max={1_000_000} />

      <RateChanges loan={loan} options={options} settled={settled} onChange={(rate_changes) => onChange({ rate_changes })} />
      {falls && (
        <SelectField label="When the rate falls" value={loan.repayment_mode}
          options={[{ value: "reset", label: "Lower my repayment" }, { value: "hold", label: "Keep paying the same" }]}
          onChange={(repayment_mode) => onChange({ repayment_mode, repayment_cents: repayment_mode === "hold" ? loan.repayment_cents : 0 })} />
      )}
      {loan.repayment_mode === "hold" && (
        <NumberField label="I pay each month" cents value={loan.repayment_cents} onChange={(repayment_cents) => onChange({ repayment_cents })} max={1_000_000}
          hint={requiredCents === undefined ? "Leave at $0 to pay the required amount." : `The required amount is ${dollarsAndCents(requiredCents)}. Leave at $0 to pay that.`} />
      )}
      <LumpSums loan={loan} onChange={(lump_sums) => onChange({ lump_sums })} />

      <details>
        <summary className="cursor-pointer">More loan options</summary>
        <div className="space-y-5 pt-4">
          <SelectField label="Interest is worked out" value={loan.interest_basis}
            options={[{ value: "monthly", label: "Monthly (simple)" }, { value: "daily", label: "Daily, like a bank statement" }]}
            onChange={(interest_basis) => onChange({ interest_basis, ...(interest_basis === "monthly" ? { frequency: "monthly" as const } : {}) })} />
          <SelectField label="Repayments" value={loan.frequency}
            options={[{ value: "monthly", label: "Monthly" }, { value: "fortnightly", label: "Fortnightly" }, { value: "weekly", label: "Weekly" }]}
            onChange={(frequency) => onChange({ frequency, ...(frequency === "monthly" ? {} : { interest_basis: "daily" as const }) })}
            hint={loan.frequency === "monthly" ? undefined : "This uses daily interest."} />
          {loan.frequency !== "monthly" && (
            <CheckField label={`Pay ${loan.frequency === "weekly" ? "a quarter" : "half"} of the monthly repayment each time`} checked={loan.accelerated}
              onChange={(accelerated) => onChange({ accelerated })}
              hint={loan.accelerated ? "That is a month's extra repayment each year, which is where the saving comes from." : "The same money over a year as monthly repayments, so it saves very little."} />
          )}
          <Minimums loan={loan} onChange={(minimums) => onChange({ minimums })} />
          <NumberField label="Offset account balance" cents value={loan.offset_cents} onChange={(offset_cents) => onChange({ offset_cents })} max={100_000_000}
            hint="You keep the money. It only reduces the interest." />
          <NumberField label="Added to the offset each month" cents value={loan.offset_monthly_cents} onChange={(offset_monthly_cents) => onChange({ offset_monthly_cents })} max={1_000_000} />
          <NumberField label="Bank fee each month" cents value={loan.bank_fee_monthly_cents} onChange={(bank_fee_monthly_cents) => onChange({ bank_fee_monthly_cents })} max={10_000} />
        </div>
      </details>
    </div>
  );
}
