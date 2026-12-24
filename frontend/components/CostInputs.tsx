// @featuretrace:property-analysis — rent, named costs and land tax
// Layer: frontend
// Data flow: form fields -> onChange() -> income, cost_lines, land_tax
// Related: frontend/components/InputPanel.tsx, frontend/lib/defaults.ts
"use client";

import { useState } from "react";
import type { AnalysisRequest, Bill, CostChange, CostLine, Options } from "@/lib/api";
import { addMonths, quarterCents, quarters, taxYearOf, today, yearFromQuarter } from "@/lib/dates";
import { costLine, typicalCost } from "@/lib/defaults";
import { dollars, dollarsAndCents, percent, taxYearName } from "@/lib/format";
import { parseBills } from "@/lib/paste";
import { CheckField, DateBox, DateField, EditableTable, NumberBox, NumberField, RateField, SelectField } from "./Fields";

// Hidden until the user adds one. The pay cycle is how each usually arrives.
const MORE_COSTS: [id: string, label: string, times: CostLine["times_a_year"]][] = [
  ["advertising", "Advertising for tenants", 1], ["building_insurance", "Building insurance", 1], ["contents_insurance", "Contents insurance", 1],
  ["cleaning", "Cleaning", 4], ["gardening", "Gardening", 12], ["pool", "Pool", 12], ["pest", "Pest inspection", 1], ["legal", "Legal", 1],
  ["accounting", "Accounting", 1], ["utilities", "Utilities", 4], ["postage", "Postage and stationery", 1], ["surveyor", "Quantity surveyor", 1],
];

const TIMES = [{ value: 1, label: "Yearly" }, { value: 2, label: "Twice a year" }, { value: 4, label: "Quarterly" }, { value: 12, label: "Monthly" }] as const;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"].map((label, i) => ({ value: i + 1, label }));

interface Props {
  options: Options;
  inputs: AnalysisRequest;
  onChange: (inputs: AnalysisRequest) => void;
}

/** Real bills by date. A table to type in, and a box to paste several. */
function Bills({ line, settled, onChange }: { line: CostLine; settled: string; onChange: (bills: Bill[]) => void }) {
  const [text, setText] = useState("");
  const read = parseBills(text);
  const { bills } = line;
  const set = (index: number, change: Partial<Bill>) => onChange(bills.map((bill, i) => (i === index ? { ...bill, ...change } : bill)));
  const clash = (bill: Bill) => line.actuals[taxYearOf(bill.date)] !== undefined;
  const early = read.rows.filter((bill) => bill.date < settled).length;
  return (
    <div className="space-y-2">
      <EditableTable caption="Bills" head={["Due", "Amount", "Note", "One-off"]} rows={bills} max={300}
        cells={(bill, index) => [
          <DateBox key="d" label="Bill due" className="w-36" min={settled} value={bill.date} onChange={(date) => set(index, { date })} />,
          <NumberBox key="a" label="Bill amount" className="w-24" cents limit={10_000_000} value={bill.amount_cents} onChange={(amount_cents) => set(index, { amount_cents })} />,
          <input key="n" aria-label="Note" className="field-box w-24" maxLength={80} value={bill.note} onChange={(event) => set(index, { note: event.target.value })} />,
          <label key="o" className="flex min-h-11 min-w-11 items-center justify-center">
            <input type="checkbox" className="size-5 accent-wattle" aria-label="One-off" checked={bill.one_off} onChange={(event) => set(index, { one_off: event.target.checked })} />
          </label>,
        ]}
        problem={(bill) => (clash(bill) ? `${taxYearName(taxYearOf(bill.date))} already has a yearly amount on the Costs view. Remove one of them.` : null)}
        onRemove={(index) => onChange(bills.filter((_, i) => i !== index))}
        addLabel="Add a bill"
        onAdd={() => onChange([...bills, { date: today() < settled ? settled : today(), amount_cents: 0, note: "", one_off: false }])} />
      <p className="hint">Once a tax year has ended, its bills replace the plan. A one-off, such as a special levy, is added to its year and never changes later ones.</p>
      <label className="hint block">
        Or paste bills: date, amount, note
        <textarea rows={2} className="field-box mt-1 block w-full font-mono text-sm" value={text} placeholder={"16/07/2025\t1,600\tLevy"} onChange={(event) => setText(event.target.value)} />
      </label>
      {text.trim() && (
        <div className="hint" role="status">
          {read.rows.length} {read.rows.length === 1 ? "bill" : "bills"} found.{read.problems.length > 0 && ` Couldn't read: ${read.problems.slice(0, 2).join("; ")}.`}
          {early > 0 && ` ${early} dated before settlement will be left out.`}
          {read.rows.length > early && (
            <button type="button" className="text-button block"
              onClick={() => { onChange([...bills, ...read.rows.filter((bill) => bill.date >= settled)].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 300)); setText(""); }}>
              Add these bills
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function CostChanges({ line, settled, onChange }: { line: CostLine; settled: string; onChange: (changes: CostChange[]) => void }) {
  const { changes } = line;
  const set = (index: number, change: Partial<CostChange>) => onChange(changes.map((each, i) => (i === index ? { ...each, ...change } : each)));
  return (
    <EditableTable caption="New amounts from a date" head={["From", "A year", "Paid"]} rows={changes} max={30}
      cells={(change, index) => [
        <DateBox key="d" label="New amount from" className="w-36" min={settled} value={change.date} onChange={(date) => set(index, { date })} />,
        <NumberBox key="a" label="New amount a year" className="w-24" cents limit={10_000_000} value={change.amount_cents} onChange={(amount_cents) => set(index, { amount_cents })} />,
        <select key="t" aria-label="How often it is paid" className="field-box" value={change.times_a_year}
          onChange={(event) => set(index, { times_a_year: Number(event.target.value) as CostChange["times_a_year"] })}>
          {TIMES.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
        </select>,
      ]}
      problem={(change, index) => (changes.some((each, i) => i !== index && each.date === change.date) ? "Two new amounts start on this date. Change one of them." : null)}
      onRemove={(index) => onChange(changes.filter((_, i) => i !== index))}
      addLabel="Add a new amount from a date"
      onAdd={() => {
        const last = changes[changes.length - 1];
        onChange([...changes, { date: addMonths(last?.date ?? settled, 12), amount_cents: last?.amount_cents ?? line.amount_cents, times_a_year: last?.times_a_year ?? line.times_a_year }]);
      }} />
  );
}

function CostRow({ line, typical, growth, settled, onChange, onRemove }: {
  line: CostLine; typical?: number; growth: number; settled: string; onChange: (change: Partial<CostLine>) => void; onRemove: () => void;
}) {
  const real = Object.keys(line.actuals).length;
  const known = [real && `${real} real ${real === 1 ? "amount" : "amounts"} on the Costs view`, line.bills.length && `${line.bills.length} ${line.bills.length === 1 ? "bill" : "bills"}`].filter(Boolean);
  return (
    <div className="space-y-2">
      <NumberField label={line.label} cents value={line.amount_cents} typical={typical} onChange={(amount_cents) => onChange({ amount_cents })} max={1_000_000}
        hint={known.length ? `Also entered: ${known.join(" and ")}` : undefined} />
      <details>
        <summary className="hint cursor-pointer">Bills, when it&apos;s paid and how it grows</summary>
        <div className="space-y-4 border-l-2 border-white/30 pt-3 pl-3">
          <SelectField label="Paid" value={line.times_a_year} options={[...TIMES]} onChange={(times_a_year) => onChange({ times_a_year })} />
          {line.times_a_year < 12 && (
            <SelectField label="A bill is due in" value={line.due_month} options={MONTHS} onChange={(due_month) => onChange({ due_month })} />
          )}
          <RateField label="Growth each year" value={line.growth_rate ?? growth} min={-20} max={20} onChange={(growth_rate) => onChange({ growth_rate })} />
          <NumberField label="First year it costs more" value={line.grows_from_year} min={2} max={40} decimals={0} onChange={(grows_from_year) => onChange({ grows_from_year })} />
          <CostChanges line={line} settled={settled} onChange={(changes) => onChange({ changes })} />
          <DateField label="Stops after" optional value={line.end_date ?? ""} min={settled} onChange={(date) => onChange({ end_date: date || null })} />
          <Bills line={line} settled={settled} onChange={(bills) => onChange({ bills })} />
          <button type="button" className="text-button" onClick={onRemove}>Remove {line.label.toLowerCase()}</button>
        </div>
      </details>
    </div>
  );
}

const GST = 1.1;
const withGst = (rate: number, add: boolean) => Math.round(rate * (add ? GST : 1) * 1e6) / 1e6;

/** Every holding cost: the usual ones, any the user adds, the property manager and letting. */
export function CostInputs({ options, inputs, onChange }: Props) {
  const { cost_lines: lines, income, property } = inputs;
  const setIncome = (change: Partial<typeof income>) => onChange({ ...inputs, income: { ...income, ...change } });
  const setLines = (cost_lines: CostLine[]) => onChange({ ...inputs, cost_lines });
  const [name, setName] = useState("");
  const [gst, setGst] = useState(false);
  const agents = income.management_changes;
  const setAgent = (index: number, change: Partial<(typeof agents)[number]>) => setIncome({ management_changes: agents.map((agent, i) => (i === index ? { ...agent, ...change } : agent)) });

  const add = () => {
    const label = name.trim();
    if (!label) return;
    const known = MORE_COSTS.find(([, title]) => title.toLowerCase() === label.toLowerCase());
    let id = known?.[0] ?? (label.toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 30) || "cost");
    while (lines.some((line) => line.id === id) || ["management", "letting", "land_tax", "bank_fees"].includes(id)) id += "_2";
    setLines([...lines, { ...costLine(id, label), times_a_year: known?.[2] ?? 12 }]);
    setName("");
  };

  return (
    <>
      <p className="hint">Amounts for a whole year.</p>
      {lines.map((line, index) => (
        <CostRow key={line.id} line={line} typical={typicalCost(options, property.dwelling, line.id)} growth={inputs.cost_growth_rate} settled={inputs.purchase.settlement_date}
          onChange={(change) => setLines(lines.map((each, i) => (i === index ? { ...each, ...change } : each)))}
          onRemove={() => setLines(lines.filter((_, i) => i !== index))} />
      ))}
      <div className="space-y-1.5">
        <label htmlFor="add-cost" className="text-[0.9375rem]">Add a cost</label>
        <div className="flex gap-2">
          <input id="add-cost" className="field-box w-full min-w-0" list="more-costs" maxLength={60} placeholder="Choose one or type a name" value={name}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => event.key === "Enter" && add()} />
          <button type="button" className="action" disabled={!name.trim() || lines.length >= 40} onClick={add}>Add</button>
        </div>
        <datalist id="more-costs">
          {MORE_COSTS.filter(([id]) => !lines.some((line) => line.id === id)).map(([id, label]) => <option key={id} value={label} />)}
        </datalist>
      </div>
      <RateField label="Property manager's fee" value={gst ? income.management_rate / GST : income.management_rate} max={50}
        onChange={(rate) => setIncome({ management_rate: withGst(rate, gst) })}
        hint={gst ? `${percent(income.management_rate)} of the rent collected, with GST` : "Share of the rent collected, with GST"} />
      <CheckField label="Plus GST" checked={gst} onChange={(on) => { setGst(on); setIncome({ management_rate: on ? withGst(income.management_rate, true) : Math.round((income.management_rate / GST) * 1e6) / 1e6 }); }}
        hint="Tick this if the agent's rate leaves GST out, such as 7% plus GST." />
      <EditableTable caption="New rates, with GST" head={["From", "Fee"]} rows={agents} max={30}
        cells={(agent, index) => [
          <DateBox key="d" label="New fee from" className="w-36" value={agent.date} onChange={(date) => setAgent(index, { date })} />,
          <NumberBox key="r" label="New fee" className="w-24" suffix="%" limit={50} value={Math.round(agent.rate * 1e4) / 100} onChange={(rate) => setAgent(index, { rate: Math.round(rate * 100) / 1e4 })} />,
        ]}
        problem={(agent, index) => (agents.some((each, i) => i !== index && each.date === agent.date) ? "Two rates start on this date. Change one of them." : null)}
        onRemove={(index) => setIncome({ management_changes: agents.filter((_, i) => i !== index) })}
        addLabel="Add a new agent or rate"
        onAdd={() => setIncome({ management_changes: [...agents, { date: addMonths(agents[agents.length - 1]?.date ?? inputs.purchase.settlement_date, 12), rate: income.management_rate }] })} />
      <NumberField label="Letting fee" value={income.letting_fee_weeks} suffix="wks" max={12} onChange={(letting_fee_weeks) => setIncome({ letting_fee_weeks })} hint="Weeks of rent for each new tenant" />
      <NumberField label="Lease renewal fee" value={income.renewal_fee_weeks} suffix="wks" max={12} onChange={(renewal_fee_weeks) => setIncome({ renewal_fee_weeks })} hint="Weeks of rent for each year the same tenant stays on" />
      {(income.letting_fee_weeks > 0 || income.renewal_fee_weeks > 0) && (
        <NumberField label="New tenant every" value={income.new_tenant_every_years} suffix="yrs" min={1} max={40} decimals={0} onChange={(new_tenant_every_years) => setIncome({ new_tenant_every_years })} />
      )}
    </>
  );
}

/** When rent is paid, empty weeks, and rent from other parts of the property. */
export function RentInputs({ inputs, onChange }: Omit<Props, "options">) {
  const { income } = inputs;
  const setIncome = (change: Partial<typeof income>) => onChange({ ...inputs, income: { ...income, ...change } });
  const setChange = (index: number, change: Partial<(typeof income.rent_changes)[number]>) =>
    setIncome({ rent_changes: income.rent_changes.map((each, i) => (i === index ? { ...each, ...change } : each)) });
  const others = income.other_rents;
  const set = (index: number, change: Partial<(typeof others)[number]>) => setIncome({ other_rents: others.map((rent, i) => (i === index ? { ...rent, ...change } : rent)) });
  return (
    <>
      <EditableTable caption="Other rents" head={["Name", "A week"]} rows={others} max={10}
        cells={(rent, index) => [
          <input key="n" aria-label="Rent name" className="field-box w-36" maxLength={60} value={rent.label} onChange={(event) => set(index, { label: event.target.value || " " })} />,
          <NumberBox key="a" label="Rent a week" className="w-28" cents limit={100_000} value={rent.weekly_cents} onChange={(weekly_cents) => set(index, { weekly_cents })} />,
        ]}
        onRemove={(index) => setIncome({ other_rents: others.filter((_, i) => i !== index) })}
        addLabel="Add another rent, such as a granny flat"
        onAdd={() => setIncome({ other_rents: [...others, { label: "Granny flat", weekly_cents: 30_000, actuals: {} }] })} />
      <EditableTable caption="Rent changes" head={["From", "A week"]} rows={income.rent_changes} max={60}
        cells={(row, index) => [
          <DateBox key="d" label="New rent from" className="w-36" value={row.date} onChange={(date) => setChange(index, { date })} />,
          <NumberBox key="a" label="New rent a week" className="w-28" cents limit={100_000} value={row.weekly_cents} onChange={(weekly_cents) => setChange(index, { weekly_cents })} />,
        ]}
        problem={(row, index) => (income.rent_changes.some((each, i) => i !== index && each.date === row.date) ? "Two rents start on this date. Change one of them." : null)}
        onRemove={(index) => setIncome({ rent_changes: income.rent_changes.filter((_, i) => i !== index) })}
        addLabel="Add a rent change"
        onAdd={() => {
          const last = income.rent_changes[income.rent_changes.length - 1];
          setIncome({ rent_changes: [...income.rent_changes, { date: addMonths(last?.date ?? inputs.purchase.settlement_date, 12), weekly_cents: last?.weekly_cents ?? income.weekly_rent_cents }] });
        }} />
      {income.rent_changes.length > 0 && <p className="hint">Rent then grows from the last change, on its anniversary. Empty weeks count only in the tax years after it.</p>}
      <DateField label="First rent payment" optional value={income.first_payment_date ?? ""} min={inputs.purchase.settlement_date} onChange={(date) => setIncome({ first_payment_date: date || null })}
        hint="Rent counts in the tax year it's paid. Leave empty if that's the day it was first available to rent." />
      <SelectField label="Rent is paid" value={income.paid}
        options={[{ value: "monthly", label: "Monthly" }, { value: "fortnightly", label: "Fortnightly" }, { value: "weekly", label: "Weekly" }]}
        onChange={(paid) => setIncome({ paid })} hint={income.paid === "monthly" ? undefined : "Some months get an extra payment, and some years get one more than others."} />
      <NumberField label="Weeks empty each year" value={income.vacancy_weeks} onChange={(vacancy_weeks) => setIncome({ vacancy_weeks })} max={52} />
    </>
  );
}

/** Land tax: estimated from the state's scale, entered, or not charged. */
export function LandTaxInputs({ options, inputs, onChange, estimateCents }: Props & { estimateCents?: number }) {
  const { property, land_tax: landTax } = inputs;
  const [quarter, setQuarter] = useState<number | null>(null);
  const setTax = (change: Partial<typeof landTax>) => onChange({ ...inputs, land_tax: { ...landTax, ...change } });
  const setProperty = (change: Partial<typeof property>) => onChange({ ...inputs, property: { ...property, ...change } });
  const state = options.states.find((s) => s.id === property.state)!;
  const dwelling = options.dwellings.find((d) => d.id === property.dwelling)!;
  if (state.land_tax_source === null) return <p className="hint">The {state.label} doesn&apos;t charge land tax.</p>;

  const mode = !landTax.applies ? "none" : landTax.annual_cents === null ? "estimate" : "own";
  const unit = property.state === "ACT" && property.dwelling !== "house";
  const parts = quarters(taxYearOf(today()));
  const exact = unit && property.block_value_cents !== null && property.unit_entitlement !== null;
  return (
    <>
      <SelectField label="Land tax" value={mode}
        options={[{ value: "estimate", label: "Estimate it" }, { value: "own", label: "Enter my amount" }, { value: "none", label: "Doesn't apply" }]}
        onChange={(next) => setTax({ applies: next !== "none", annual_cents: next === "own" ? (estimateCents ?? 0) : null })} />
      {mode === "own" && (
        <>
          <NumberField key={quarter} label={quarter === null ? "Land tax a year" : "Land tax for the quarter"} cents max={1_000_000}
            value={quarter === null ? (landTax.annual_cents ?? 0) : quarterCents(landTax.annual_cents ?? 0, parts[quarter].days)}
            onChange={(cents) => setTax({ annual_cents: quarter === null ? cents : yearFromQuarter(cents, parts[quarter].days) })}
            hint={quarter === null ? "It grows from your first year of ownership." : `That's ${dollarsAndCents(landTax.annual_cents ?? 0)} for a whole year.`} />
          <CheckField label="This is one quarter" checked={quarter !== null} onChange={(on) => setQuarter(on ? 0 : null)} />
          {quarter !== null && (
            <SelectField label="Quarter" value={quarter} options={parts.map(({ label, days }, value) => ({ value, label: `${label}, ${days} days` }))} onChange={setQuarter} />
          )}
        </>
      )}
      {mode !== "none" && <p className="hint">For what a past year really cost, choose Land tax on the Costs view.</p>}
      {mode === "estimate" && unit && (
        <>
          <NumberField label="Block value (AUV)" cents value={property.block_value_cents ?? 0} max={1_000_000_000}
            onChange={(value) => setProperty(value ? { block_value_cents: value, unit_entitlement: property.unit_entitlement ?? 0.01 } : { block_value_cents: null, unit_entitlement: null })}
            hint="The whole block's average unimproved value. It's on your rates notice." />
          {exact && (
            <NumberField label="Unit entitlement" suffix="%" min={0.0001} max={100} decimals={4} value={Math.round(property.unit_entitlement! * 1e6) / 1e4}
              onChange={(share) => setProperty({ unit_entitlement: share / 100 })} hint="Also on your rates notice." />
          )}
        </>
      )}
      {mode === "estimate" && !unit && (
        <>
          <NumberField label="Land value" cents value={property.land_value_cents ?? Math.round(property.price_cents * dwelling.land_share)} max={100_000_000}
            typical={Math.round(property.price_cents * dwelling.land_share)} onChange={(land_value_cents) => setProperty({ land_value_cents })}
            hint={property.land_value_cents === null
              ? `Assumed to be ${percent(dwelling.land_share, 0)} of the price. Your rates notice has the real figure.`
              : property.dwelling === "house" ? undefined : "For strata, use your lot's share of the land."} />
        </>
      )}
      {mode === "estimate" && (
        <p className="hint">
          {estimateCents !== undefined && `${dollars(estimateCents)} a year, or ${dollarsAndCents(quarterCents(estimateCents, 92))} for a quarter of 92 days. `}
          {taxYearOf(inputs.purchase.settlement_date) < state.land_tax_first_year && `Years before ${taxYearName(state.land_tax_first_year)} use that year's scale, the oldest one here. `}
          {unit && !exact && "This is rough: it guesses your share of the land. Enter both figures from your rates notice for the real method. "}
          Uses the <a className="underline" href={state.land_tax_source} target="_blank" rel="noreferrer">{property.state} scale</a> ({state.land_tax_period}) for one
          person who owns no other taxable land there. {inputs.tax.owners.length > 1 && "It isn't adjusted for joint owners. "}Companies, trusts and foreign owners pay more.
        </p>
      )}
    </>
  );
}
