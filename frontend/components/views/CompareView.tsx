// @featuretrace:property-analysis — compare saved properties, loans, and plan the deposit
// Layer: frontend
// Data flow: Scenario[] -> analyse() -> Properties; offers -> compareLoans() -> Loans
// Related: frontend/components/views/DepositPlan.tsx, backend/app/calculations/refinance.py
"use client";

import { useEffect, useState } from "react";
import { analyse, ApiError, compareLoans, type Analysis, type AnalysisRequest, type Offer, type OfferResult } from "@/lib/api";
import { dollars, duration, percent, taxYearName } from "@/lib/format";
import { store, stored, type Scenario } from "@/lib/scenarios";
import { CheckField, NumberBox, NumberField, RateField, SelectField } from "../Fields";
import DepositPlan from "./DepositPlan";

type Kind = "cents" | "rate" | "months";
interface Measure {
  label: string;
  group: string;
  kind: Kind;
  /** 1 when more is better, -1 when less is. 0 has no better or worse. */
  better: 1 | 0 | -1;
  values: (number | null)[];
}

const write = (kind: Kind, value: number | null) => (value === null ? "n/a" : kind === "cents" ? dollars(value) : kind === "rate" ? percent(value) : duration(value));

function Difference({ measure, value }: { measure: Measure; value: number | null }) {
  const first = measure.values[0];
  if (value === null || first === null) return <>n/a</>;
  const change = value - first;
  if (!change) return <>Same</>;
  const good = change * measure.better > 0;
  return (
    <span className={measure.better ? (good ? "text-cottage" : "text-manor") : undefined}>
      {change > 0 ? "+" : "−"}{write(measure.kind, Math.abs(change))}{measure.better !== 0 && ` ${good ? "better" : "worse"}`}
    </span>
  );
}

/** Measures down the side and choices across. Under 768 px, one measure to a card. */
function Comparison({ caption, names, measures }: { caption: string; names: string[]; measures: Measure[] }) {
  const [differences, setDifferences] = useState(false);
  const cell = (measure: Measure, i: number) => (differences && i > 0 ? <Difference measure={measure} value={measure.values[i]} /> : write(measure.kind, measure.values[i]));
  const groups = [...new Set(measures.map((measure) => measure.group))];
  return (
    <div className="space-y-3">
      <CheckField label={`Show differences from ${names[0]}`} checked={differences} onChange={setDifferences} />
      <div className="space-y-4 md:hidden">
        {measures.map((measure) => (
          <div key={measure.label} className="border-t border-line pt-2">
            <h3 className="font-semibold">{measure.label}</h3>
            <dl className="grid grid-cols-[1fr_auto] gap-x-4">
              {names.map((name, i) => <div key={i} className="contents"><dt className="break-words">{name}</dt><dd className="text-right">{cell(measure, i)}</dd></div>)}
            </dl>
          </div>
        ))}
      </div>
      <table className="w-full text-right max-md:hidden">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr><td className="border-b-2 border-ink" />{names.map((name, i) => <th key={i} scope="col" className="border-b-2 border-ink px-3 py-2">{name}</th>)}</tr>
        </thead>
        {groups.map((group) => (
          <tbody key={group}>
            <tr><th scope="colgroup" colSpan={names.length + 1} className="pt-4 pb-1 text-left text-slate">{group}</th></tr>
            {measures.filter((measure) => measure.group === group).map((measure) => (
              <tr key={measure.label} className="border-b border-line">
                <th scope="row" className="py-1.5 pr-3 text-left font-normal">{measure.label}</th>
                {names.map((_, i) => <td key={i} className="px-3">{cell(measure, i)}</td>)}
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}

function Properties({ scenarios, onDuplicateDeposit }: { scenarios: Scenario[]; onDuplicateDeposit: (percent: number) => void }) {
  const [picked, setPicked] = useState<string[]>(() => scenarios.slice(0, 3).map((each) => each.id));
  const [results, setResults] = useState<Record<string, Analysis>>({});
  const [error, setError] = useState<string | null>(null);
  const [held, setHeld] = useState(10);
  const [deposit, setDeposit] = useState(12);
  const chosen = scenarios.filter((each) => picked.includes(each.id)).slice(0, 4);
  const wanted = JSON.stringify(chosen.map((each) => [each.id, each.inputs]));

  useEffect(() => {
    const controller = new AbortController();
    const list = JSON.parse(wanted) as [string, AnalysisRequest][];
    const timer = setTimeout(() => {
      Promise.all(list.map(async ([id, inputs]) => [id, await analyse(inputs, controller.signal)] as const))
        .then((all) => { setResults(Object.fromEntries(all)); setError(null); })
        .catch((reason) => { if (reason instanceof ApiError) setError(`One of these can't be worked out. ${reason.message}`); });
    }, 150);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [wanted]);

  const ready = chosen.filter((each) => results[each.id]);
  const get = (label: string, group: string, kind: Kind, better: 1 | 0 | -1, value: (a: Analysis, inputs: AnalysisRequest) => number | null): Measure => ({
    label, group, kind, better, values: ready.map((each) => value(results[each.id], each.inputs)),
  });
  const week = (cents: number, months = 12) => Math.round((cents / months) * (12 / 52));
  const full = (a: Analysis) => a.tax_years.find((y) => y.months === 12) ?? a.tax_years[0];
  const sold = (a: Analysis) => a.tax_years[Math.min(a.tax_years.length - 1, a.tax_years.findIndex((y) => y === full(a)) + held - 1)];
  return (
    <div className="space-y-6">
      <fieldset>
        <legend className="mb-1">Choose two to four saved properties</legend>
        <div className="flex flex-wrap gap-x-6">
          {scenarios.map((each) => (
            <CheckField key={each.id} label={each.name} checked={picked.includes(each.id)}
              onChange={(on) => setPicked(on ? [...picked, each.id].slice(-4) : picked.filter((id) => id !== each.id))} />
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center gap-3">
        <span>Copy the open property with a deposit of</span>
        <NumberBox label="Deposit" className="w-24" suffix="%" limit={100} value={deposit} onChange={setDeposit} />
        <button type="button" className="action" onClick={() => onDuplicateDeposit(deposit)}>Copy and compare</button>
      </div>
      {error && <p role="alert" className="border-l-4 border-manor bg-white px-4 py-3">{error}</p>}
      {ready.length < 2 ? (
        <p>Save a second property, or copy this one with another deposit.</p>
      ) : (
        <>
          <SelectField label="Sold after" value={held} options={[3, 5, 7, 10, 15, 20, 30].map((years) => ({ value: years, label: `${years} full years` }))} onChange={setHeld} />
          <Comparison caption="Saved properties" names={ready.map((each) => each.name)} measures={[
            get("Price", "To buy", "cents", 0, (_, i) => i.property.price_cents),
            get("Deposit", "To buy", "cents", 0, (a) => a.upfront.deposit_cents),
            get("Cash to buy", "To buy", "cents", -1, (a) => a.cash_needed_cents),
            get("Before tax, first full year", "Cash a week", "cents", 1, (a) => week(full(a).before_tax_cents, full(a).months)),
            get("After tax, first full year", "Cash a week", "cents", 1, (a) => week(full(a).after_tax_cents, full(a).months)),
            get("Costs a year", "Cash a week", "cents", -1, (a) => a.years[0].total_costs_cents),
            get("Gross yield", "Yields", "rate", 1, (a) => a.yields.gross),
            get("Net yield", "Yields", "rate", 1, (a) => a.yields.net),
            get("Borrowed", "Loan", "cents", 0, (a) => a.loan.borrowed_cents),
            get("Repayment a month", "Loan", "cents", -1, (a) => a.loan.actual.first_payment_cents),
            get("Total interest", "Loan", "cents", -1, (a) => a.loan.actual.total_interest_cents),
            get("Cash in hand", "If you sell", "cents", 1, (a) => sold(a).sale.in_hand_cents),
            get("Profit", "If you sell", "cents", 1, (a) => sold(a).sale.profit_cents),
            get("Return a year", "If you sell", "rate", 1, (a) => sold(a).sale.annual_return),
            get("Against savings", "If you sell", "cents", 1, (a) => sold(a).sale.ahead_of_savings_cents),
          ]} />
          <p className="text-slate">Sold at the end of {[...new Set(ready.map((each) => taxYearName(sold(results[each.id]).tax_year)))].join(" or ")}.</p>
        </>
      )}
    </div>
  );
}

interface OfferInput extends Offer { offset: boolean; redraw: boolean; extras: boolean }
const blank = (name: string, annual_rate: number): OfferInput => ({
  name, annual_rate, fixed_months: 0, revert_rate: null, term_months: null, upfront_cents: 0, yearly_cents: 0, cashback_cents: 0, offset: true, redraw: true, extras: true,
});
const SWITCHING = {
  discharge_cents: "Discharge fee", registration_cents: "Registration", title_search_cents: "Title search", valuation_cents: "Valuation",
  settlement_cents: "Settlement fee", break_cents: "Break cost on a fixed rate", lmi_cents: "Lenders mortgage insurance",
} as const;
type Switching = Record<keyof typeof SWITCHING, number>;
const noCost = Object.fromEntries(Object.keys(SWITCHING).map((key) => [key, 0])) as Switching;

function OfferForm({ offer, current, onChange, onRemove }: { offer: OfferInput; current: boolean; onChange: (change: Partial<OfferInput>) => void; onRemove?: () => void }) {
  return (
    <fieldset className="space-y-3 border-t-2 border-ink pt-3">
      <legend className="sr-only">{offer.name}</legend>
      <input aria-label="Name" className="field-box w-full font-semibold" maxLength={60} value={offer.name} onChange={(event) => onChange({ name: event.target.value })} />
      <RateField label="Rate" value={offer.annual_rate} onChange={(annual_rate) => onChange({ annual_rate })} max={30} />
      <SelectField label="Type" value={offer.fixed_months} options={[0, 12, 24, 36, 48, 60].map((m) => ({ value: m, label: m ? `Fixed ${m / 12} ${m === 12 ? "year" : "years"}` : "Variable" }))}
        onChange={(fixed_months) => onChange({ fixed_months, revert_rate: fixed_months ? (offer.revert_rate ?? offer.annual_rate) : null })} />
      {offer.revert_rate !== null && <RateField label="Rate after that" value={offer.revert_rate} onChange={(revert_rate) => onChange({ revert_rate })} max={30} />}
      <NumberField label="Fees a year" cents value={offer.yearly_cents} onChange={(yearly_cents) => onChange({ yearly_cents })} max={10_000} />
      {!current && (
        <>
          <NumberField label="Upfront fees" cents value={offer.upfront_cents} onChange={(upfront_cents) => onChange({ upfront_cents })} max={100_000} />
          <NumberField label="Cashback" cents value={offer.cashback_cents} onChange={(cashback_cents) => onChange({ cashback_cents })} max={100_000} />
          <SelectField label="Term" value={offer.term_months ?? 0} options={[{ value: 0, label: "Same as now" }, ...[15, 20, 25, 30].map((years) => ({ value: years * 12, label: `${years} years` }))]}
            onChange={(term) => onChange({ term_months: term || null })} />
        </>
      )}
      <CheckField label="Offset account" checked={offer.offset} onChange={(offset) => onChange({ offset })} />
      <CheckField label="Redraw" checked={offer.redraw} onChange={(redraw) => onChange({ redraw })} />
      <CheckField label="Extra repayments allowed" checked={offer.extras} onChange={(extras) => onChange({ extras })} />
      {onRemove && <button type="button" className="text-button" onClick={onRemove}>Remove this offer</button>}
    </fieldset>
  );
}

/** Drop what the API doesn't ask for: the yes and no features are only shown. */
const forApi = ({ name, annual_rate, fixed_months, revert_rate, term_months, upfront_cents, yearly_cents, cashback_cents }: OfferInput): Offer => ({
  name: name.trim() || "Offer", annual_rate, fixed_months, revert_rate, term_months, upfront_cents, yearly_cents, cashback_cents,
});

function Loans({ analysis, inputs }: { analysis: Analysis; inputs: AnalysisRequest }) {
  const { as_of: now } = analysis;
  const longest = Math.max(...inputs.loans.map((loan) => loan.term_months));
  const [balance, setBalance] = useState(now.balance_cents || analysis.loan.borrowed_cents);
  const [left, setLeft] = useState(Math.max(1, now.started ? longest - now.month : longest));
  const [current, setCurrent] = useState(() => ({ ...blank("Current loan", now.annual_rate), yearly_cents: inputs.loans.reduce((sum, loan) => sum + loan.bank_fee_monthly_cents * 12, 0) }));
  const [saved] = useState(() => stored("property-calculator.offers", { offers: [blank("Offer 1", Math.max(0, now.annual_rate - 0.005))], switching: noCost }));
  const [offers, setOffers] = useState<OfferInput[]>(saved.offers);
  const [switching, setSwitching] = useState<Switching>(saved.switching);
  const [results, setResults] = useState<OfferResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    store("property-calculator.offers", { offers, switching });
    const controller = new AbortController();
    const timer = setTimeout(() => {
      compareLoans({ balance_cents: balance, months_left: left, current: forApi(current), offers: offers.map(forApi), switching }, controller.signal)
        .then((next) => { setResults(next); setError(null); })
        .catch((reason) => { if (reason instanceof ApiError) setError(reason.message); });
    }, 150);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [balance, left, current, offers, switching]);

  const all = [current, ...offers];
  const ready = results?.length === all.length ? results : null;
  const row = (label: string, group: string, kind: Kind, better: 1 | 0 | -1, value: (r: OfferResult, i: number) => number | null): Measure => ({ label, group, kind, better, values: ready!.map(value) });
  return (
    <div className="space-y-8">
      <div className="max-w-md space-y-3">
        <NumberField label="Balance to refinance" cents value={balance} min={1} max={100_000_000} onChange={setBalance} />
        <NumberField label="Months left" value={left} min={1} max={600} decimals={0} onChange={setLeft} hint={duration(left)} />
      </div>
      <div className="grid gap-8 md:grid-cols-2 xl:grid-cols-3">
        <OfferForm offer={current} current onChange={(change) => setCurrent({ ...current, ...change })} />
        {offers.map((offer, i) => (
          <OfferForm key={i} offer={offer} current={false} onChange={(change) => setOffers(offers.map((each, j) => (j === i ? { ...each, ...change } : each)))}
            onRemove={offers.length > 1 ? () => setOffers(offers.filter((_, j) => j !== i)) : undefined} />
        ))}
      </div>
      {offers.length < 4 && <button type="button" className="action" onClick={() => setOffers([...offers, blank(`Offer ${offers.length + 1}`, offers[offers.length - 1].annual_rate)])}>Add an offer</button>}
      <details>
        <summary>Costs of switching, {dollars(Object.values(switching).reduce((a, b) => a + b, 0))}</summary>
        <div className="max-w-md space-y-3 pt-3">
          {(Object.keys(SWITCHING) as (keyof Switching)[]).map((key) => (
            <NumberField key={key} label={SWITCHING[key]} cents value={switching[key]} max={100_000} onChange={(cents) => setSwitching({ ...switching, [key]: cents })} />
          ))}
        </div>
      </details>
      {error && <p role="alert" className="border-l-4 border-manor bg-white px-4 py-3">{error}</p>}
      {ready && (
        <>
          <div className="max-w-[62ch] space-y-2 text-lg">
            {ready.slice(1).map((result, i) => (
              <p key={i}>
                {result.pays_for_itself_month === null
                  ? `${result.name} never pays for itself.`
                  : `${result.name} pays for itself in ${duration(result.pays_for_itself_month)} and ${result.saved_full_cents < 0 ? "costs" : "saves"} ${dollars(Math.abs(result.saved_full_cents))} ${result.saved_full_cents < 0 ? "more " : ""}over the full term.`}
                {result.longer_term && ` It runs for ${duration(result.months)}, so a lower repayment there isn't a saving.`}
              </p>
            ))}
          </div>
          <Comparison caption="Loans" names={ready.map((result) => result.name)} measures={[
            row("Rate", "Repayments", "rate", -1, (_, i) => all[i].annual_rate),
            row("A month", "Repayments", "cents", -1, (r) => r.monthly_cents),
            row("A fortnight, same money", "Repayments", "cents", -1, (r) => r.fortnightly_cents),
            row("A week, same money", "Repayments", "cents", -1, (r) => r.weekly_cents),
            row("A year", "Repayments", "cents", -1, (r) => r.yearly_cents),
            row("Highest month", "Repayments", "cents", -1, (r) => r.highest_payment_cents),
            row("Paid once to switch", "Interest and fees", "cents", -1, (r) => r.once_cents),
            row("Over 2 years", "Interest and fees", "cents", -1, (r) => r.cost_2_years_cents),
            row("Over 5 years", "Interest and fees", "cents", -1, (r) => r.cost_5_years_cents),
            row("Over the full term", "Interest and fees", "cents", -1, (r) => r.cost_full_cents),
            row("Term", "Interest and fees", "months", 0, (r) => r.months),
          ]} />
          <table className="w-full max-w-2xl text-center">
            <caption className="sr-only">Features</caption>
            <thead><tr><th scope="col" className="text-left">Loan</th>{["Offset", "Redraw", "Extra repayments"].map((head) => <th key={head} scope="col">{head}</th>)}</tr></thead>
            <tbody>
              {all.map((offer, i) => (
                <tr key={i} className="border-t border-line"><th scope="row" className="py-1.5 text-left font-normal">{offer.name}</th>{[offer.offset, offer.redraw, offer.extras].map((has, j) => <td key={j}>{has ? "Yes" : "No"}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}

const PARTS = { properties: "Properties", loans: "Loans", deposit: "Deposit plan" } as const;

interface Props {
  scenarios: Scenario[];
  analysis: Analysis;
  inputs: AnalysisRequest;
  onDuplicateDeposit: (percent: number) => void;
}

/** Three comparisons that share a view: properties, loans, and savings against what is due. */
export default function CompareView({ scenarios, analysis, inputs, onDuplicateDeposit }: Props) {
  const [part, setPart] = useState<keyof typeof PARTS>("properties");
  return (
    <div className="space-y-8">
      <h1 id="view-heading" tabIndex={-1} className="headline max-w-[20ch]">{{ properties: "Which property?", loans: "Which loan?", deposit: "Will the deposit be ready?" }[part]}</h1>
      <div className="no-print flex flex-wrap gap-2">
        {(Object.keys(PARTS) as (keyof typeof PARTS)[]).map((key) => <button key={key} type="button" className="action" aria-pressed={part === key} onClick={() => setPart(key)}>{PARTS[key]}</button>)}
      </div>
      {part === "properties" && <Properties scenarios={scenarios} onDuplicateDeposit={onDuplicateDeposit} />}
      {part === "loans" && <Loans analysis={analysis} inputs={inputs} />}
      {part === "deposit" && <DepositPlan analysis={analysis} inputs={inputs} />}
    </div>
  );
}
