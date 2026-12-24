// @featuretrace:property-analysis — owners, income and depreciation
// Layer: frontend
// Data flow: form fields or a pasted report -> onChange() -> AnalysisRequest.tax
// Related: frontend/components/InputPanel.tsx, frontend/lib/paste.ts
"use client";

import { useState } from "react";
import type { AnalysisRequest, DepreciationYear } from "@/lib/api";
import { dollars, taxYearName } from "@/lib/format";
import { parseDepreciation } from "@/lib/paste";
import { EditableTable, NumberBox, NumberField, RateField, SelectField } from "./Fields";

type Tax = AnalysisRequest["tax"];
interface Props {
  tax: Tax;
  newBuild: boolean;
  /** Whether any loan has a bank statement. */
  tracked: boolean;
  onChange: (change: Partial<Tax>) => void;
}

/** The last owner's share is whatever the others leave. */
function withLastShare(owners: Tax["owners"]): Tax["owners"] {
  const others = owners.slice(0, -1).reduce((sum, owner) => sum + owner.share, 0);
  return owners.map((owner, i) => (i === owners.length - 1 ? { ...owner, share: Math.max(0.0001, Math.round((1 - others) * 1e4) / 1e4) } : owner));
}

const INCOME = "income";
const OTHER = "other";
// Resident rates from July 2026 with the 2% Medicare levy.
const RATES = [
  { value: "0", label: "0%, up to $18,200" },
  { value: "0.17", label: "17%, $18,201 to $45,000" },
  { value: "0.32", label: "32%, $45,001 to $135,000" },
  { value: "0.39", label: "39%, $135,001 to $190,000" },
  { value: "0.47", label: "47%, over $190,000" },
  { value: OTHER, label: "Another rate" },
  { value: INCOME, label: "Work it out from income" },
];

/** A tax rate by income band, so nobody has to enter an income. */
function TaxRate({ label, rate, income_cents, onChange }: {
  label: string; rate: number | null; income_cents: number; onChange: (change: { tax_rate?: number | null; other_income_cents?: number }) => void;
}) {
  const [typing, setTyping] = useState(false);
  const known = rate !== null && RATES.some((each) => each.value === String(rate));
  const value = rate === null ? INCOME : known && !typing ? String(rate) : OTHER;
  return (
    <>
      <SelectField label={label} value={value} options={RATES}
        onChange={(next) => { setTyping(next === OTHER); onChange({ tax_rate: next === INCOME ? null : next === OTHER ? (rate ?? 0.32) : Number(next) }); }}
        hint={value === INCOME ? undefined : "By taxable income, with the 2% Medicare levy. If the loss takes someone into a lower band, the real saving is smaller."} />
      {value === OTHER && <RateField label="Tax rate" value={rate ?? 0} onChange={(tax_rate) => onChange({ tax_rate })} max={60} />}
      {value === INCOME && (
        <NumberField label="Other taxable income" cents value={income_cents} onChange={(other_income_cents) => onChange({ other_income_cents })} max={100_000_000}
          hint="A year, before this property. It handles a loss that crosses two bands." />
      )}
    </>
  );
}

function Owners({ tax, onChange }: Omit<Props, "newBuild" | "tracked">) {
  const { owners } = tax;
  const set = (next: Tax["owners"]) => onChange({ owners: next.length > 1 ? withLastShare(next) : [], other_income_cents: next[0]?.other_income_cents ?? tax.other_income_cents, tax_rate: next.length ? (next[0].tax_rate ?? null) : tax.tax_rate });
  const spent = (index: number) => owners.slice(0, -1).reduce((sum, owner, i) => sum + (i === index ? 0 : owner.share), 0);
  return (
    <>
      <SelectField label="Who owns it" value={owners.length ? "more" : "me"} options={[{ value: "me", label: "Just me" }, { value: "more", label: "More than one person" }]}
        onChange={(who) => set(who === "me" ? [] : [{ share: 0.5, other_income_cents: tax.other_income_cents, tax_rate: tax.tax_rate }, { share: 0.5, other_income_cents: 0, tax_rate: tax.tax_rate }])} />
      {owners.length ? (
        <>
          <EditableTable caption="Owners" head={["Owner", "Share"]} rows={owners} max={4}
            cells={(owner, index) => [
              <span key="o">Owner {index + 1}</span>,
              index === owners.length - 1
                ? <span key="s" className="px-2.5">{Math.round(owner.share * 1e4) / 100}%</span>
                : <NumberBox key="s" label="Share" className="w-20" suffix="%" min={0.01} limit={Math.round((0.9999 - spent(index)) * 1e4) / 100} value={Math.round(owner.share * 1e4) / 100}
                    onChange={(share) => set(owners.map((o, i) => (i === index ? { ...o, share: share / 100 } : o)))} />,
            ]}
            onRemove={(index) => set(owners.filter((_, i) => i !== index))}
            addLabel="Add an owner"
            onAdd={() => set([...owners.map((o) => ({ ...o, share: Math.floor(o.share * 0.75 * 1e4) / 1e4 })), { share: 0.25, other_income_cents: 0, tax_rate: owners[0].tax_rate ?? null }])} />
          {owners.map((owner, index) => (
            <TaxRate key={index} label={`Owner ${index + 1}'s tax rate`} rate={owner.tax_rate ?? null} income_cents={owner.other_income_cents}
              onChange={(change) => set(owners.map((o, i) => (i === index ? { ...o, ...change } : o)))} />
          ))}
          <p className="hint">Each owner is taxed on their legal share. Land tax still uses the scale for one person.</p>
        </>
      ) : (
        <TaxRate label="Your tax rate" rate={tax.tax_rate} income_cents={tax.other_income_cents} onChange={onChange} />
      )}
    </>
  );
}

function Report({ schedule, diminishing, onChange }: { schedule: DepreciationYear[]; diminishing: boolean; onChange: (rows: DepreciationYear[]) => void }) {
  const [text, setText] = useState("");
  const read = parseDepreciation(text);
  const total = (name: "diminishing_cents" | "prime_cents") => dollars(schedule.reduce((sum, row) => sum + row[name], 0));
  const set = (index: number, change: Partial<DepreciationYear>) => onChange(schedule.map((row, i) => (i === index ? { ...row, ...change } : row)));
  return (
    <div className="space-y-3">
      <label className="block text-[0.9375rem]">
        Paste from your report
        <textarea className="field-box mt-1 block w-full font-mono text-sm" rows={3} value={text} onChange={(event) => setText(event.target.value)}
          placeholder={"2024-25\t7,000\t6,000\t5,000"} />
      </label>
      <p className="hint">One line a year: the year, diminishing value, prime cost and, if you have it, the building part.</p>
      {text.trim() && (
        <div className="hint" role="status">
          {read.rows.length} {read.rows.length === 1 ? "year" : "years"} found
          {read.rows.length > 0 && `, ${taxYearName(read.rows[0].tax_year)} to ${taxYearName(read.rows[read.rows.length - 1].tax_year)}, ${dollars(read.rows.reduce((sum, r) => sum + r.diminishing_cents, 0))} by diminishing value`}
          .{read.problems.length > 0 && ` Couldn't read: ${read.problems.slice(0, 3).join("; ")}.`}
          {read.rows.length > 0 && (
            <button type="button" className="text-button block" onClick={() => { onChange(read.rows); setText(""); }}>Use these years</button>
          )}
        </div>
      )}
      <EditableTable caption="Claims from the report" head={["Year", "Diminishing", "Prime cost"]} rows={schedule} max={60}
        cells={(row, index) => [
          <span key="y" className="whitespace-nowrap">{taxYearName(row.tax_year)}</span>,
          <NumberBox key="d" label="Diminishing value claim" className="w-24" cents limit={10_000_000} value={row.diminishing_cents} onChange={(cents) => set(index, { diminishing_cents: cents })} />,
          <NumberBox key="p" label="Prime cost claim" className="w-24" cents limit={10_000_000} value={row.prime_cents} onChange={(cents) => set(index, { prime_cents: cents })} />,
        ]}
        onRemove={(index) => onChange(schedule.filter((_, i) => i !== index))} />
      {schedule.length > 0 && (
        <p className="hint">
          Totals: {total("diminishing_cents")} diminishing, {total("prime_cents")} prime cost. Check them against your report. The {diminishing ? "diminishing value" : "prime cost"} column
          is used for every year. {schedule.some((row) => row.building_cents === null) && "With no building part, the whole claim is treated as building, which comes off your cost base when you sell. "}
          Leave out of Furnishings anything the report already covers.
        </p>
      )}
    </div>
  );
}

/** Owners, their income, and depreciation from an estimate or a surveyor's report. */
export default function TaxInputs({ tax, newBuild, tracked, onChange }: Props) {
  const { owners } = tax;
  const own = owners.some((owner) => owner.schedule?.length);
  const [wanted, setWanted] = useState(false);
  const report = wanted || own || tax.schedule.length > 0;
  // Whose report is open: an owner, or -1 for one that covers the whole property.
  const [picked, setPicked] = useState(own ? 0 : -1);
  const who = picked < owners.length ? picked : -1;
  const missing = owners.flatMap((owner, i) => (owner.schedule?.length ? [] : [`owner ${i + 1}`]));
  return (
    <>
      <Owners tax={tax} onChange={onChange} />
      <SelectField label="Depreciation" value={report ? "report" : "estimate"} options={[{ value: "estimate", label: "Estimate" }, { value: "report", label: "From my report" }]}
        onChange={(kind) => { setWanted(kind === "report"); if (kind === "estimate") onChange({ schedule: [], owners: owners.map((owner) => ({ ...owner, schedule: [] })) }); }} />
      {report ? (
        <>
          {owners.length > 0 && (
            <>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Whose report">
                {[-1, ...owners.keys()].map((i) => (
                  <button key={i} type="button" className="action" aria-pressed={i === who} onClick={() => setPicked(i)}>{i < 0 ? "Whole property" : `Owner ${i + 1}`}</button>
                ))}
              </div>
              <p className="hint">Surveyors can give each owner a report, because small items are written off sooner on a small share. Enter each owner&apos;s own figures. They&apos;re used as they are, not split again.</p>
              {own && missing.length > 0 && (
                <p role="status" className="border-l-4 border-[#ff9c8c] bg-white/10 px-3 py-2">Add the report for {missing.join(" and ")}. Until then they claim their share of the whole property&apos;s.</p>
              )}
            </>
          )}
          <Report key={who} schedule={who < 0 ? tax.schedule : (owners[who].schedule ?? [])} diminishing={tax.diminishing}
            onChange={(schedule) => onChange(who < 0 ? { schedule } : { owners: owners.map((owner, i) => (i === who ? { ...owner, schedule } : owner)) })} />
        </>
      ) : (
        <>
          <NumberField label="Original building cost" cents value={tax.construction_cost_cents} onChange={(construction_cost_cents) => onChange({ construction_cost_cents })} max={100_000_000}
            hint="From a quantity surveyor's report. You claim 2.5% a year until the building is 40 years old." />
          <NumberField label="Building age" value={tax.building_age_years} onChange={(building_age_years) => onChange({ building_age_years })} max={200} decimals={0} suffix="yrs" />
          {newBuild && (
            <NumberField label="New fixtures in the price" cents value={tax.fixtures_cents} onChange={(fixtures_cents) => onChange({ fixtures_cents })} max={10_000_000}
              hint="Carpet, blinds, oven, air conditioning. Established homes can't claim these." />
          )}
        </>
      )}
      <SelectField label="Depreciation method" value={tax.diminishing ? "diminishing" : "prime"} options={[{ value: "diminishing", label: "Diminishing value" }, { value: "prime", label: "Prime cost" }]}
        onChange={(method) => onChange({ diminishing: method === "diminishing" })} hint="Diminishing value claims more in the early years. You can't change method part-way." />
      <SelectField label="Count loan interest" value={tax.interest_method ?? "auto"}
        options={[{ value: "auto", label: tracked ? "As charged (statement entered)" : "The usual way" }, { value: "charged", label: "As charged by the bank" }, { value: "accrued", label: "As it builds up" }]}
        onChange={(method) => onChange({ interest_method: method === "auto" ? null : method })}
        hint="Banks' yearly summaries count interest on the day it's charged. Counting it as it builds up splits the charge that crosses 30 June. Ask your accountant which to use." />
      <NumberField label="Average life of fixtures and furnishings" value={tax.asset_life_years} onChange={(asset_life_years) => onChange({ asset_life_years })} min={1} max={40} suffix="yrs" />
    </>
  );
}
