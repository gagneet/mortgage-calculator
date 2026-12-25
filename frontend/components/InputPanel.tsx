// @featuretrace:property-analysis — every input for an analysis
// Layer: frontend
// Data flow: form fields -> onChange() -> AnalysisRequest
// Related: frontend/app/page.tsx, frontend/components/LoanInputs.tsx, frontend/components/CostInputs.tsx, frontend/components/TaxInputs.tsx
"use client";

import { useState } from "react";
import type { Analysis, AnalysisRequest, ApiError, DwellingId, Loan, Options } from "@/lib/api";
import { addMonths, daysBefore, taxYearOf, today } from "@/lib/dates";
import { newLoan, typicalCost } from "@/lib/defaults";
import { dollars, percent, taxYearName } from "@/lib/format";
import { CostInputs, LandTaxInputs, RentInputs } from "./CostInputs";
import DwellingPicker from "./DwellingPicker";
import { CheckField, DateBox, DateField, EditableTable, NumberBox, NumberField, RateField, Section, SelectField } from "./Fields";
import LoanInputs from "./LoanInputs";
import SettlementInputs from "./SettlementInputs";
import TaxInputs from "./TaxInputs";

type BuyingKey = "legal_cents" | "inspection_cents" | "searches_cents" | "adjustments_cents" | "building_work_cents" | "removable_items_cents" | "furnishings_cents";
type BuyingField = { key: BuyingKey; label: string; hint?: string };

const CHECKS: BuyingField[] = [
  { key: "legal_cents", label: "Solicitor or conveyancer" },
  { key: "inspection_cents", label: "Building and pest inspections" },
  { key: "searches_cents", label: "Searches and certificates" },
  { key: "adjustments_cents", label: "Settlement adjustments", hint: "Rates, water and strata the seller had paid ahead. Deducted in the first tax year." },
];
const READY: BuyingField[] = [
  { key: "building_work_cents", label: "Building work before renting", hint: "Structural work, such as a new bathroom. Claimed at 2.5% a year." },
  { key: "removable_items_cents", label: "New removable items", hint: "Blinds, carpet, an oven. Claimed over their life." },
  { key: "furnishings_cents", label: "Furnishings" },
];

/** Which section an error from the API belongs beside. */
function sectionOf(error: ApiError | null): string | null {
  if (!error) return null;
  const { path, message } = error;
  if (/^loans?(\.|$)/.test(path) || /part of the loan/.test(message)) return "loan";
  if (path.startsWith("purchase") || /settlement|contract/i.test(message)) return "buying";
  if (/^(cost_lines|annual_costs|land_tax)/.test(path) || /Each cost|Block value|block value/.test(message)) return "holding";
  if (path.startsWith("tax")) return "tax";
  if (path.startsWith("sale.selling")) return "selling";
  if (/^(sale|income|cost_growth)/.test(path) || /Known values/.test(message) || /growth|valuations/.test(path)) return "assumptions";
  return null;
}

interface Props {
  options: Options;
  inputs: AnalysisRequest;
  onChange: (inputs: AnalysisRequest) => void;
  analysis: Analysis | null;
  error: ApiError | null;
}

/** Every input. It holds no figures of its own: each edit returns a whole new request through onChange. */
export default function InputPanel({ options, inputs, onChange, analysis, error }: Props) {
  const { property, loans, income, purchase, tax, sale } = inputs;
  const [tab, setTab] = useState(0);
  const at = Math.min(tab, loans.length - 1);
  const loan = loans[at];
  const wrong = (section: string) => (sectionOf(error) === section ? error!.message : null);

  const setProperty = (change: Partial<typeof property>) => onChange({ ...inputs, property: { ...property, ...change } });
  const setPurchase = (change: Partial<typeof purchase>) => onChange({ ...inputs, purchase: { ...purchase, ...change } });
  const setTax = (change: Partial<typeof tax>) => onChange({ ...inputs, tax: { ...tax, ...change } });
  const setSale = (change: Partial<typeof sale>) => onChange({ ...inputs, sale: { ...sale, ...change } });
  const setIncome = (change: Partial<typeof income>) => onChange({ ...inputs, income: { ...income, ...change } });
  const setLoan = (change: Partial<Loan>, index = at) => onChange({ ...inputs, loans: loans.map((each, i) => (i === index ? { ...each, ...change } : each)) });

  const state = options.states.find((s) => s.id === property.state)!;
  const total = loans.reduce((sum, each) => sum + each.amount_cents, 0);

  const pickDwelling = (id: DwellingId) =>
    onChange({
      ...inputs,
      property: { ...property, dwelling: id, ...(id === "house" ? { block_value_cents: null, unit_entitlement: null } : {}) },
      // Swap in the new type's typical costs, but keep any amount the user has changed.
      cost_lines: inputs.cost_lines.map((line) =>
        line.amount_cents === typicalCost(options, property.dwelling, line.id) ? { ...line, amount_cents: typicalCost(options, id, line.id)! } : line),
    });

  const setSettlement = (settlement_date: string) => {
    // Keep the first repayment a month behind unless the user has moved it. It is never before settlement, or two months or more after it.
    const usual = loans[0].start_date === addMonths(purchase.settlement_date, 1);
    const kept = loans[0].start_date >= settlement_date && loans[0].start_date < addMonths(settlement_date, 2);
    const start_date = usual || !kept ? addMonths(settlement_date, 1) : loans[0].start_date;
    onChange({
      ...inputs,
      purchase: {
        ...purchase, settlement_date,
        contract_date: purchase.contract_date > settlement_date ? settlement_date : purchase.contract_date,
        first_rented_date: purchase.first_rented_date && purchase.first_rented_date < settlement_date ? null : purchase.first_rented_date,
      },
      loans: loans.map((each) => ({ ...each, start_date })),
    });
  };

  const buying = ({ key, label, hint }: BuyingField) => (
    <NumberField key={key} label={label} cents value={purchase[key]} onChange={(cents) => setPurchase({ [key]: cents })} min={key === "adjustments_cents" ? -1_000_000 : 0} max={10_000_000} hint={hint} />
  );
  const { valuations, growth_by_year: byYear } = property;
  const growthYears = Object.keys(byYear).map(Number).sort((a, b) => a - b);
  const rentNow = [...income.rent_changes].filter((row) => row.date <= today()).sort((a, b) => a.date.localeCompare(b.date)).pop();
  const reported = tax.schedule.length > 0 || tax.owners.some((owner) => owner.schedule?.length);
  const actLimit = Math.round(sale.inflation_rate * 1.1 * 1e4) / 1e4;

  return (
    <form onSubmit={(event) => event.preventDefault()} aria-label="Property details">
      <div className="space-y-5 pb-5">
        <p className="hint"><a className="underline" href="https://github.com/gagneet/mortgage-calculator/blob/master/docs/USER_GUIDE.md" target="_blank" rel="noreferrer">User guide</a></p>
        <p className="hint">These six give you an answer. Everything else is optional and starts at a typical amount.</p>
        <DwellingPicker dwellings={options.dwellings} value={property.dwelling} onChange={pickDwelling} />
        <SelectField label="State" value={property.state} options={options.states.map((s) => ({ value: s.id, label: s.label }))}
          onChange={(id) => setProperty({ state: id, ...(id === "ACT" ? {} : { block_value_cents: null, unit_entitlement: null }) })} />
        <NumberField label="Purchase price" cents value={property.price_cents} onChange={(price_cents) => setProperty({ price_cents })} min={50_000} max={100_000_000} />
        <NumberField label="Weekly rent" cents value={income.weekly_rent_cents} onChange={(weekly_rent_cents) => setIncome({ weekly_rent_cents })} max={2_500} limit={100_000} step={5} slider
          hint={rentNow ? `The first rent. It's ${dollars(rentNow.weekly_cents)} now, from your rent changes under Assumptions.` : undefined} />
      </div>

      <Section title="Loan" open error={wrong("loan")}
        summary={`${dollars(total)} at ${percent(loans[0].annual_rate)}, ${Math.round(loans[0].term_months / 12)} years${loans.length > 1 ? `, ${loans.length} parts` : ""}`}>
        {loans.length > 1 && (
          <>
            <div className="flex flex-wrap gap-2">
              {loans.map((_, i) => <button key={i} type="button" className="action" aria-pressed={i === at} onClick={() => setTab(i)}>Loan {i + 1}</button>)}
            </div>
            <NumberField label={`Loan ${at + 1}'s share`} suffix="%" max={100} value={total ? Math.round((loan.amount_cents / total) * 1e4) / 100 : 0}
              hint={`Moves money between the parts and keeps the total at ${dollars(total)}.`}
              onChange={(share) => {
                const mine = Math.round((total * share) / 100);
                const rest = total - loan.amount_cents;
                let left = total - mine;
                const others = loans.flatMap((_, i) => (i === at ? [] : [i]));
                onChange({
                  ...inputs,
                  loans: loans.map((each, i) => {
                    if (i === at) return { ...each, amount_cents: mine };
                    const cents = i === others[others.length - 1] ? left : Math.round((total - mine) * (rest ? each.amount_cents / rest : 1 / others.length));
                    left -= cents;
                    return { ...each, amount_cents: cents };
                  }),
                });
              }} />
          </>
        )}
        <LoanInputs key={at} loan={loan} options={options} priceCents={property.price_cents} settled={purchase.settlement_date}
          requiredCents={analysis?.loans[at]?.actual.required_payment_cents}
          rateNow={loans.length === 1 && analysis?.as_of.started ? analysis.as_of.annual_rate : undefined} onChange={setLoan} />
        <div className="flex flex-wrap gap-4">
          {loans.length < 4 && (
            <button type="button" className="text-button"
              onClick={() => {
                const half = Math.floor(loan.amount_cents / 2);
                onChange({ ...inputs, loans: [...loans.map((each, i) => (i === at ? { ...each, amount_cents: each.amount_cents - half } : each)), { ...newLoan(half, loan.start_date), annual_rate: loan.annual_rate, term_months: loan.term_months }] });
                setTab(loans.length);
              }}>
              Split this loan
            </button>
          )}
          {loans.length > 1 && (
            <button type="button" className="text-button"
              onClick={() => {
                const kept = loans.filter((_, i) => i !== at);
                onChange({ ...inputs, loans: kept.map((each, i) => (i ? each : { ...each, amount_cents: each.amount_cents + loan.amount_cents })) });
                setTab(0);
              }}>
              Remove loan {at + 1}
            </button>
          )}
        </div>
      </Section>

      <Section title="Buying costs" error={wrong("buying")} summary={analysis ? `${dollars(analysis.cash_needed_cents)} cash to buy` : undefined}>
        <SelectField label="Type of home" value={purchase.new_build ? "new" : "established"} options={[{ value: "established", label: "Established" }, { value: "new", label: "New build" }]}
          onChange={(kind) => setPurchase({ new_build: kind === "new" })} hint="New: off the plan, never lived in, or a house and land package on vacant land, when you're the first owner. Established: anything else, even if renovated. The tax office's definition is still being finalised, so check a borderline case." />
        <DateField label="Contract signed" value={purchase.contract_date} max={purchase.settlement_date} onChange={(contract_date) => setPurchase({ contract_date })}
          hint="Tax rules follow this date. Off-the-plan contracts are often signed years before settlement. Homes under contract by 12 May 2026 keep the old negative gearing rules." />
        <DateField label="Settlement" value={purchase.settlement_date} onChange={setSettlement} hint="The day you become the owner. Tax years are counted from here." />
        <DateField label="First repayment" value={loans[0].start_date} min={purchase.settlement_date} max={daysBefore(addMonths(purchase.settlement_date, 2), 1)} hint="Usually a month after settlement."
          onChange={(start_date) => onChange({ ...inputs, loans: loans.map((each) => ({ ...each, start_date })) })} />
        <DateField label="First available to rent" optional value={purchase.first_rented_date ?? ""} min={purchase.settlement_date}
          onChange={(date) => setPurchase({ first_rented_date: date || null })}
          hint="Leave empty if that's settlement. Costs before it are still paid, but can't be deducted because the property wasn't rented or advertised." />

        <SettlementInputs inputs={inputs} onChange={onChange} />

        <h3 className="font-semibold">Government</h3>
        <SelectField label="Stamp duty" value={purchase.stamp_duty_cents === null ? "estimate" : "own"} options={[{ value: "estimate", label: "Estimate it" }, { value: "own", label: "Enter my amount" }]}
          onChange={(mode) => setPurchase({ stamp_duty_cents: mode === "own" ? (analysis?.stamp_duty_estimate_cents ?? 0) : null })} />
        {purchase.stamp_duty_cents === null ? (
          <p className="hint">
            {analysis && `${dollars(analysis.stamp_duty_estimate_cents)}. `}Uses the{" "}
            <a className="underline" href={state.duty_source} target="_blank" rel="noreferrer">{property.state} investor scale</a> ({state.duty_period}). Foreign buyers pay more.
          </p>
        ) : (
          <NumberField label="Stamp duty amount" cents value={purchase.stamp_duty_cents} onChange={(stamp_duty_cents) => setPurchase({ stamp_duty_cents })} max={10_000_000} />
        )}
        <NumberField label="Title transfer fee" cents value={purchase.registration_cents} onChange={(registration_cents) => setPurchase({ registration_cents })} max={10_000_000}
          hint={property.state === "ACT" ? "The ACT fee is $496." : `Check the fee with the ${property.state} land titles office.`} />

        <h3 className="font-semibold">Legal and checks</h3>
        {CHECKS.map(buying)}

        <h3 className="font-semibold">Lender{loans.length > 1 && `, loan ${at + 1}`}</h3>
        <NumberField label="Upfront loan fees" cents value={loan.fees_cents} onChange={(fees_cents) => setLoan({ fees_cents })} max={1_000_000} hint="Include the mortgage registration fee." />
        <NumberField label="Lenders mortgage insurance" cents value={loan.lmi_cents} onChange={(lmi_cents) => setLoan({ lmi_cents })} max={1_000_000} />
        {loan.lmi_cents > 0 && (
          <CheckField label="The lender added this to my loan" checked={loan.lmi_borrowed} onChange={(lmi_borrowed) => setLoan({ lmi_borrowed })}
            hint={analysis && loan.lmi_borrowed ? `Loan to value is ${percent(analysis.loan.lvr, 1)}, or ${percent(analysis.loan.lvr_with_fees, 1)} with the insurance.` : undefined} />
        )}

        <h3 className="font-semibold">Getting it ready to rent</h3>
        {READY.map((field) => (
          <div key={field.key} className="space-y-1.5">
            {buying(field)}
            {reported && (field.key === "building_work_cents" || field.key === "removable_items_cents") && purchase[field.key] > 0 && (
              <CheckField label="Already in the depreciation report" checked={field.key === "building_work_cents" ? purchase.building_work_in_report : purchase.removable_items_in_report}
                onChange={(on) => setPurchase(field.key === "building_work_cents" ? { building_work_in_report: on } : { removable_items_in_report: on })}
                hint="Tick this if the surveyor counted it, so it isn't claimed twice. It still counts as money spent." />
            )}
          </div>
        ))}
        <NumberField label="Rebate from the builder or seller" cents value={purchase.rebate_cents} onChange={(rebate_cents) => setPurchase({ rebate_cents })} max={10_000_000} />
      </Section>

      <Section title="Holding costs" error={wrong("holding")} summary={analysis ? `${dollars(analysis.years[0].total_costs_cents)} in the first year` : undefined}>
        <CostInputs options={options} inputs={inputs} onChange={onChange} />
        <LandTaxInputs options={options} inputs={inputs} onChange={onChange} estimateCents={analysis?.land_tax_estimate_cents} />
      </Section>

      <Section title="Tax" error={wrong("tax")}
        summary={tax.owners.length ? `${tax.owners.length} owners` : tax.tax_rate === null ? `${dollars(tax.other_income_cents)} of other income` : `${percent(tax.tax_rate, 0)} tax rate`}>
        <TaxInputs tax={tax} newBuild={purchase.new_build} tracked={loans.some((each) => each.statement)} onChange={setTax} />
      </Section>

      <Section title="Selling" error={wrong("selling")} summary={`${percent(sale.selling_rate, 1)} commission`}>
        <RateField label="Agent's commission" value={sale.selling_rate} onChange={(selling_rate) => setSale({ selling_rate })} max={20} />
        <NumberField label="Advertising and legal" cents value={sale.selling_fixed_cents} onChange={(selling_fixed_cents) => setSale({ selling_fixed_cents })} max={1_000_000} hint="In today's dollars" />
      </Section>

      <Section title="Assumptions" error={wrong("assumptions")} summary={`Property ${percent(property.growth_rate, 1)}, rent ${percent(income.growth_rate, 1)}, costs ${percent(inputs.cost_growth_rate, 1)} a year`}>
        <RentInputs inputs={inputs} onChange={onChange} />
        <RateField label="Rent growth each year" value={income.growth_rate} onChange={(growth_rate) => setIncome({ growth_rate })} max={10} step={0.1} slider typical={0.03}
          hint={property.state === "ACT" ? (
            <>
              The ACT limits rises to 110% of the rise in Canberra&apos;s rents index. <a className="underline" href={options.reference.act_rent_limit_source} target="_blank" rel="noreferrer">See the rule</a>.{" "}
              <button type="button" className="underline" onClick={() => setIncome({ growth_rate: actLimit })}>Use 110% of your inflation rate, {percent(actLimit)}</button>. That&apos;s the most it can rise, not what to expect.
            </>
          ) : undefined} />
        <RateField label="Cost growth each year" value={inputs.cost_growth_rate} onChange={(cost_growth_rate) => onChange({ ...inputs, cost_growth_rate })} max={10} step={0.1} slider typical={0.03} />
        <RateField label="Property growth each year" value={property.growth_rate} onChange={(growth_rate) => setProperty({ growth_rate })} min={-5} max={10} step={0.1} slider typical={0.03}
          hint="Past growth isn't a forecast." />
        <SelectField label="Growth is" value={growthYears.length ? "years" : property.growth_range ? "range" : "same"}
          options={[{ value: "same", label: "The same every year" }, { value: "range", label: "Low, expected, high" }, { value: "years", label: "Year by year" }]}
          onChange={(kind) => setProperty({ growth_range: kind === "range" ? 0.02 : 0, growth_by_year: kind === "years" ? { [taxYearOf(purchase.settlement_date) + 1]: property.growth_rate } : {} })} />
        {property.growth_range > 0 && (
          <RateField label="How far low and high are" value={property.growth_range} onChange={(growth_range) => setProperty({ growth_range })} min={0.1} max={10}
            hint={`Shows ${percent(property.growth_rate - property.growth_range, 1)} and ${percent(property.growth_rate + property.growth_range, 1)} beside your rate on the Overview.`} />
        )}
        {growthYears.length > 0 && (
          <EditableTable caption="Growth in single years" head={["Year", "Growth"]} rows={growthYears}
            cells={(year) => [
              <span key="y">{taxYearName(year)}</span>,
              <NumberBox key="g" label={`Growth in ${taxYearName(year)}`} className="w-24" suffix="%" min={-20} limit={20} value={Math.round(byYear[year] * 1e4) / 100}
                onChange={(rate) => setProperty({ growth_by_year: { ...byYear, [year]: rate / 100 } })} />,
            ]}
            onRemove={(index) => setProperty({ growth_by_year: Object.fromEntries(growthYears.filter((_, i) => i !== index).map((year) => [year, byYear[year]])) })}
            addLabel="Add the next year" onAdd={() => setProperty({ growth_by_year: { ...byYear, [growthYears[growthYears.length - 1] + 1]: property.growth_rate } })} />
        )}
        <EditableTable caption="Known values" head={["Date", "Value"]} rows={valuations}
          cells={(row, index) => [
            <DateBox key="d" label="Valuation date" className="w-36" min={addMonths(purchase.settlement_date, 1)} value={row.date}
              onChange={(date) => setProperty({ valuations: valuations.map((v, i) => (i === index ? { ...v, date } : v)) })} />,
            <NumberBox key="v" label="Value" className="w-36" cents min={1} limit={100_000_000} value={row.value_cents}
              onChange={(value_cents) => setProperty({ valuations: valuations.map((v, i) => (i === index ? { ...v, value_cents } : v)) })} />,
          ]}
          problem={(row, index) => (valuations.some((v, i) => i !== index && v.date === row.date) ? "Two values have this date. Change one of them." : null)}
          onRemove={(index) => setProperty({ valuations: valuations.filter((_, i) => i !== index) })}
          addLabel="Add a known value"
          onAdd={() => {
            const last = valuations.map((v) => v.date).sort().pop() ?? purchase.settlement_date;
            setProperty({ valuations: [...valuations, { date: addMonths(last, 12), value_cents: valuations[valuations.length - 1]?.value_cents ?? property.price_cents }] });
          }} />
        <RateField label="Inflation" value={sale.inflation_rate} onChange={(inflation_rate) => setSale({ inflation_rate })} max={10} step={0.1} slider typical={0.025}
          hint="Reduces your taxable gain and sets today's dollars." />
        <div className="space-y-1">
          <p className="hint">
            Average inflation to {options.reference.inflation.to.slice(0, 7)}, from the{" "}
            <a className="underline" href={options.reference.inflation.source} target="_blank" rel="noreferrer">ABS and Reserve Bank</a>, checked {options.reference.inflation.checked}. The past isn&apos;t a forecast.
          </p>
          <div className="flex flex-wrap gap-x-4">
            {options.reference.inflation.averages.map(({ years, rate }) => (
              <button key={years} type="button" className="text-button" onClick={() => setSale({ inflation_rate: rate })}>{years} years, {percent(rate)}</button>
            ))}
          </div>
        </div>
        <RateField label="Savings account rate" value={sale.savings_rate} onChange={(savings_rate) => setSale({ savings_rate })} max={20} hint="Before tax. Used to compare this with leaving your cash in the bank." />
      </Section>
    </form>
  );
}
