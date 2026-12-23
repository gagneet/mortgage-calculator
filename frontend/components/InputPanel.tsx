// @featuretrace:property-analysis — every input for an analysis
// Layer: frontend
// Data flow: form fields -> onChange() -> AnalysisRequest
// Related: frontend/app/page.tsx, frontend/components/Fields.tsx, frontend/components/DwellingPicker.tsx, frontend/lib/api.ts
"use client";

import { useState, type ReactNode } from "react";
import type { AnalysisRequest, CostKey, DwellingId, Options } from "@/lib/api";
import { COST_KEYS } from "@/lib/api";
import { dollars, percent } from "@/lib/format";
import DwellingPicker from "./DwellingPicker";
import { NumberField, SelectField } from "./Fields";

const COST_FIELDS: Record<CostKey, { label: string; max: number }> = {
  strata_cents: { label: "Strata levies", max: 20_000 },
  council_rates_cents: { label: "Council rates", max: 8_000 },
  water_sewerage_cents: { label: "Water and sewerage", max: 4_000 },
  insurance_cents: { label: "Insurance", max: 8_000 },
  maintenance_cents: { label: "Repairs and upkeep", max: 15_000 },
};

const PERIODS = [
  { value: 1, label: "Per year" },
  { value: 4, label: "Per quarter" },
  { value: 12, label: "Per month" },
];

const TERMS = [10, 15, 20, 25, 30, 35, 40].map((years) => ({ value: years * 12, label: `${years} years` }));

function Section({ title, open = false, children }: { title: string; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} className="border-t border-white/15 py-4">
      <summary className="cursor-pointer text-lg font-semibold">{title}</summary>
      <div className="space-y-5 pt-4">{children}</div>
    </details>
  );
}

interface Props {
  options: Options;
  inputs: AnalysisRequest;
  onChange: (inputs: AnalysisRequest) => void;
  landTaxEstimateCents?: number;
}

/** Every input. It holds no figures of its own: each edit returns a whole new request through onChange. */
export default function InputPanel({ options, inputs, onChange, landTaxEstimateCents }: Props) {
  const [period, setPeriod] = useState(1);
  const { property, loan, income, annual_costs: costs, land_tax: landTax } = inputs;

  const setProperty = (change: Partial<typeof property>) => onChange({ ...inputs, property: { ...property, ...change } });
  const setLoan = (change: Partial<typeof loan>) => onChange({ ...inputs, loan: { ...loan, ...change } });
  const setIncome = (change: Partial<typeof income>) => onChange({ ...inputs, income: { ...income, ...change } });

  const dwelling = options.dwellings.find((d) => d.id === property.dwelling)!;
  const state = options.states.find((s) => s.id === property.state)!;
  const hasLandTax = state.land_tax_source !== null;

  const pickDwelling = (id: DwellingId) => {
    const next = options.dwellings.find((d) => d.id === id)!;
    // Swap in the new type's typical costs, but keep any amount the user has changed.
    const merged = { ...costs };
    for (const key of COST_KEYS) {
      if (costs[key] === dwelling.annual_costs[key]) merged[key] = next.annual_costs[key];
    }
    onChange({ ...inputs, property: { ...property, dwelling: id }, annual_costs: merged });
  };

  const landTaxMode = !landTax.applies ? "none" : landTax.annual_cents === null ? "estimate" : "own";
  const setLandTaxMode = (mode: string) =>
    onChange({
      ...inputs,
      land_tax: { applies: mode !== "none", annual_cents: mode === "own" ? (landTaxEstimateCents ?? 0) : null },
    });

  const setRateChange = (index: number, change: Partial<{ month: number; rate: number }>) =>
    setLoan({ rate_changes: loan.rate_changes.map((c, i) => (i === index ? { ...c, ...change } : c)) });

  return (
    <form onSubmit={(event) => event.preventDefault()} aria-label="Property details">
      <div className="space-y-5 pb-5">
        <DwellingPicker dwellings={options.dwellings} value={property.dwelling} onChange={pickDwelling} />
        <SelectField
          label="State"
          value={property.state}
          options={options.states.map((s) => ({ value: s.id, label: s.label }))}
          onChange={(id) => setProperty({ state: id })}
        />
        <NumberField
          label="Purchase price"
          cents
          value={property.price_cents}
          onChange={(price_cents) => setProperty({ price_cents })}
          min={50_000}
          max={3_000_000}
          limit={100_000_000}
          step={5_000}
        />
        <NumberField
          label="Weekly rent"
          cents
          value={income.weekly_rent_cents}
          onChange={(weekly_rent_cents) => setIncome({ weekly_rent_cents })}
          max={2_500}
          limit={100_000}
          step={5}
        />
      </div>

      <Section title="Loan" open>
        <NumberField
          label="Loan amount"
          cents
          value={loan.amount_cents}
          onChange={(amount_cents) => setLoan({ amount_cents })}
          max={3_000_000}
          limit={100_000_000}
          step={5_000}
          hint={`${percent(loan.amount_cents / property.price_cents, 0)} of the price`}
        />
        <NumberField
          label="Interest rate"
          value={Math.round(loan.annual_rate * 10_000) / 100}
          onChange={(rate) => setLoan({ annual_rate: rate / 100 })}
          max={12}
          limit={30}
          step={0.05}
          suffix="%"
        />
        <SelectField
          label="Loan term"
          value={loan.term_months}
          options={TERMS}
          onChange={(term_months) =>
            setLoan({ term_months, rate_changes: loan.rate_changes.filter((c) => c.month <= term_months) })
          }
        />
        <NumberField
          label="Extra repayment each month"
          cents
          value={loan.extra_monthly_cents}
          onChange={(extra_monthly_cents) => setLoan({ extra_monthly_cents })}
          max={5_000}
          limit={1_000_000}
          step={50}
        />
        <NumberField
          label="Upfront loan fees"
          cents
          value={loan.fees_cents}
          onChange={(fees_cents) => setLoan({ fees_cents })}
          max={5_000}
          limit={1_000_000}
          step={50}
        />
        <div className="flex items-center justify-between gap-3">
          <label htmlFor="start-date" className="text-[0.9375rem]">
            First repayment
          </label>
          <input
            id="start-date"
            type="date"
            required
            min="1980-01-01"
            max="2199-12-31"
            className="field-box w-44"
            defaultValue={loan.start_date}
            onChange={(event) => event.target.validity.valid && setLoan({ start_date: event.target.value })}
          />
        </div>

        <fieldset className="space-y-4">
          <legend className="text-[0.9375rem]">Rate changes later in the loan</legend>
          {loan.rate_changes.map((change, index) => (
            <div key={index} className="space-y-2 border-l-2 border-wattle pl-3">
              <NumberField
                label="From loan month"
                slider={false}
                min={2}
                max={loan.term_months}
                step={1}
                value={change.month}
                onChange={(month) => setRateChange(index, { month: Math.round(month) })}
              />
              <NumberField
                label="New rate"
                max={12}
                limit={30}
                step={0.05}
                suffix="%"
                value={Math.round(change.rate * 10_000) / 100}
                onChange={(rate) => setRateChange(index, { rate: rate / 100 })}
              />
              <button
                type="button"
                className="text-button"
                onClick={() => setLoan({ rate_changes: loan.rate_changes.filter((_, i) => i !== index) })}
              >
                Remove this change
              </button>
            </div>
          ))}
          {loan.rate_changes.length < 10 && (
            <button
              type="button"
              className="text-button"
              onClick={() => {
                const last = Math.max(1, ...loan.rate_changes.map((c) => c.month));
                setLoan({
                  rate_changes: [
                    ...loan.rate_changes,
                    { month: Math.min(last + 24, loan.term_months), rate: Math.min(0.3, loan.annual_rate + 0.01) },
                  ],
                });
              }}
            >
              Add a rate change
            </button>
          )}
        </fieldset>
      </Section>

      <Section title="Holding costs" open>
        <SelectField label="Show amounts" value={period} options={PERIODS} onChange={setPeriod} />
        {COST_KEYS.map((key) => (
          <NumberField
            key={`${key}-${period}`}
            label={COST_FIELDS[key].label}
            cents
            value={Math.round(costs[key] / period)}
            onChange={(cents) => onChange({ ...inputs, annual_costs: { ...costs, [key]: Math.round(cents * period) } })}
            max={Math.ceil(COST_FIELDS[key].max / period / 50) * 50}
            limit={Math.floor(1_000_000 / period)}
            step={period === 1 ? 50 : 10}
            hint={
              key === "strata_cents" && property.dwelling === "house"
                ? "Usually nothing for a house on its own title."
                : undefined
            }
          />
        ))}
        <NumberField
          label="Property manager's fee"
          value={Math.round(income.management_rate * 10_000) / 100}
          onChange={(rate) => setIncome({ management_rate: rate / 100 })}
          max={15}
          limit={50}
          step={0.1}
          suffix="%"
          hint="Share of the rent collected"
        />
      </Section>

      <Section title="Land tax" open>
        {hasLandTax ? (
          <>
            <SelectField
              label="Land tax"
              value={landTaxMode}
              options={[
                { value: "estimate", label: "Estimate it" },
                { value: "own", label: "Enter my amount" },
                { value: "none", label: "Doesn't apply" },
              ]}
              onChange={setLandTaxMode}
            />
            {landTaxMode === "estimate" && (
              <>
                <NumberField
                  label="Land value"
                  cents
                  value={property.land_value_cents ?? Math.round(property.price_cents * dwelling.land_share)}
                  onChange={(land_value_cents) => setProperty({ land_value_cents })}
                  max={3_000_000}
                  limit={100_000_000}
                  step={5_000}
                  hint={
                    property.land_value_cents === null
                      ? `Assumed to be ${percent(dwelling.land_share, 0)} of the price. Your rates notice has the real figure.`
                      : "For strata, use your lot's share of the land."
                  }
                />
                {property.land_value_cents !== null && (
                  <button type="button" className="text-button" onClick={() => setProperty({ land_value_cents: null })}>
                    Use the typical share again
                  </button>
                )}
                <p className="text-sm text-mist">
                  {landTaxEstimateCents !== undefined && `${dollars(landTaxEstimateCents)} a year. `}
                  Uses the{" "}
                  <a className="underline" href={state.land_tax_source!} target="_blank" rel="noreferrer">
                    {property.state} scale
                  </a>{" "}
                  ({state.land_tax_period}) for one person who owns no other taxable land there. Companies, trusts and
                  foreign owners pay more.
                </p>
              </>
            )}
            {landTaxMode === "own" && (
              <NumberField
                label="Land tax per year"
                cents
                value={landTax.annual_cents ?? 0}
                onChange={(annual_cents) => onChange({ ...inputs, land_tax: { applies: true, annual_cents } })}
                max={20_000}
                limit={1_000_000}
                step={50}
              />
            )}
          </>
        ) : (
          <p className="text-sm text-mist">The {state.label} doesn&apos;t charge land tax.</p>
        )}
      </Section>

      <Section title="Assumptions">
        <NumberField
          label="Weeks empty each year"
          value={income.vacancy_weeks}
          onChange={(vacancy_weeks) => setIncome({ vacancy_weeks })}
          max={12}
          limit={52}
          step={0.5}
        />
        <NumberField
          label="Rent growth each year"
          value={Math.round(income.growth_rate * 10_000) / 100}
          onChange={(rate) => setIncome({ growth_rate: rate / 100 })}
          max={10}
          step={0.1}
          suffix="%"
        />
        <NumberField
          label="Cost growth each year"
          value={Math.round(inputs.cost_growth_rate * 10_000) / 100}
          onChange={(rate) => onChange({ ...inputs, cost_growth_rate: rate / 100 })}
          max={10}
          step={0.1}
          suffix="%"
        />
        <NumberField
          label="Property growth each year"
          value={Math.round(property.growth_rate * 10_000) / 100}
          onChange={(rate) => setProperty({ growth_rate: rate / 100 })}
          min={-5}
          max={10}
          step={0.1}
          suffix="%"
        />
      </Section>
    </form>
  );
}
