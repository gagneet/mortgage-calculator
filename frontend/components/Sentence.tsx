// @featuretrace:property-analysis — the whole first screen's questions as one sentence
// Layer: frontend
// Data flow: Sentence -> quick edits -> page inputs
// Related: frontend/lib/quick.ts, frontend/components/views/RealityView.tsx
"use client";

import type { Analysis, AnalysisRequest, DwellingId, Options } from "@/lib/api";
import { addMonths, daysBefore, today } from "@/lib/dates";
import { typicalCost } from "@/lib/defaults";
import { dollars, monthName, percent } from "@/lib/format";
import { asBuyer, asOwner, depositOf, isDetailed, owningOf, withPrice, type Owning } from "@/lib/quick";
import { DateBox, NumberBox } from "./Fields";

const PLAIN: [string, string][] = [["house", "house"], ["townhouse", "townhouse"], ["villa", "villa"], ["apartment", "apartment"], ["unit", "unit"]];
const HOMES: Record<DwellingId, string> = { house: "a house", townhouse: "a townhouse", villa: "a villa", apartment: "an apartment", unit: "a unit" };
/** Each state as it reads in a sentence. */
export const PLACES: Record<string, string> = {
  ACT: "the ACT", NSW: "New South Wales", NT: "the Northern Territory", QLD: "Queensland", SA: "South Australia", TAS: "Tasmania", VIC: "Victoria", WA: "Western Australia",
};

function Choice({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (value: string) => void }) {
  return (
    <select aria-label={label} className="field-box" value={value} onChange={(event) => onChange(event.target.value)}>
      {options.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
    </select>
  );
}

interface Props {
  options: Options;
  inputs: AnalysisRequest;
  analysis: Analysis;
  onChange: (inputs: AnalysisRequest) => void;
  onDetails: () => void;
}

/** Eight blanks for a buyer, eight for an owner. A property with a bank statement is read back instead. */
export default function Sentence({ options, inputs, analysis, onChange, onDetails }: Props) {
  const { property, purchase, income } = inputs;
  const now = analysis.reality;
  const owns = analysis.as_of.started || inputs.loans[0].statement !== null;

  if (isDetailed(inputs, analysis.as_of.started)) {
    return (
      <p className="sentence sentence-read">
        {owns ? <>I own {HOMES[property.dwelling]} in {PLACES[property.state]}, bought in {monthName(purchase.settlement_date)}</> : <>I&apos;m buying {HOMES[property.dwelling]} in {PLACES[property.state]}, settling in {monthName(purchase.settlement_date)}</>} for {dollars(property.price_cents)}.
        It {owns ? "rents" : "would rent"} for <strong>{dollars(now.weekly_rent_cents)}</strong> a week. I {owns ? "owe" : "would owe"} <strong>{dollars(now.balance_cents)}</strong> at <strong>{percent(now.annual_rate)}</strong> and
        pay <strong>{dollars(now.repayment_cents)}</strong> a month.{" "}
        <button type="button" className="text-button" onClick={onDetails}>Change this</button>
      </p>
    );
  }

  const own = owningOf(inputs, today(), now.balance_cents);
  const setOwn = (change: Partial<Owning>) => onChange(asOwner(inputs, { ...own, ...change }, today()));
  const pickHome = (dwelling: DwellingId) => onChange({
    ...inputs,
    property: { ...property, dwelling, ...(dwelling === "house" ? { block_value_cents: null, unit_entitlement: null } : {}) },
    cost_lines: inputs.cost_lines.map((line) => (line.amount_cents === typicalCost(options, property.dwelling, line.id) ? { ...line, amount_cents: typicalCost(options, dwelling, line.id)! } : line)),
  });
  const pickPlace = (state: string) => onChange({ ...inputs, property: { ...property, state, block_value_cents: null, unit_entitlement: null } });
  const deposit = depositOf(inputs);
  const setRate = (rate: number) => (owns ? setOwn({ rate }) : onChange({ ...inputs, loans: [{ ...inputs.loans[0], annual_rate: rate }] }));
  const rate = (
    <NumberBox label="Interest rate" className="w-22" suffix="%" limit={30} value={Math.round(inputs.loans[0].annual_rate * 1e4) / 100} onChange={(value) => setRate(Math.round(value * 1e4) / 1e6)} />
  );

  return (
    <div className="sentence" role="group" aria-label="About the property">
      <Choice label="Buying or already own" value={owns ? "own" : "buy"} options={[["buy", "I’m looking at"], ["own", "I already own"]]}
        onChange={(kind) => onChange(kind === "own"
          ? asOwner(inputs, { bought: addMonths(today(), -24), owed_cents: inputs.loans[0].amount_cents, rate: inputs.loans[0].annual_rate, pay_cents: Math.ceil(now.needed_cents / 100) * 100 }, today())
          : asBuyer(inputs, today()))} />{" "}
      {!owns && <><Choice label="New or established" value={purchase.new_build ? "new" : "old"} options={[["old", "an established"], ["new", "a new"]]}
        onChange={(kind) => onChange({ ...inputs, purchase: { ...purchase, new_build: kind === "new" } })} />{" "}</>}
      <Choice label="Type of home" value={property.dwelling} options={owns ? Object.entries(HOMES) : PLAIN} onChange={(id) => pickHome(id as DwellingId)} /> in{" "}
      <Choice label="State or territory" value={property.state} options={Object.entries(PLACES)} onChange={pickPlace} />
      {owns && <>, bought on <DateBox label="Bought on" className="w-42" value={own.bought} onChange={(bought) => bought < daysBefore(today(), 14) && setOwn({ bought })} /></>} for{" "}
      <NumberBox label="Price" className="w-38" cents min={50_000} limit={100_000_000} value={property.price_cents}
        onChange={(price) => onChange(owns ? { ...inputs, property: { ...property, price_cents: price } } : withPrice(inputs, price, Math.min(deposit, price)))} />.{" "}
      {owns ? "It rents for" : "It would rent for"}{" "}
      <NumberBox label="Weekly rent" className="w-26" cents limit={100_000} value={income.weekly_rent_cents} onChange={(weekly_rent_cents) => onChange({ ...inputs, income: { ...income, weekly_rent_cents } })} /> a week.{" "}
      {owns ? (
        <>
          I owe <NumberBox label="Owed today" className="w-38" cents limit={100_000_000} value={own.owed_cents} onChange={(owed_cents) => setOwn({ owed_cents })} /> at {rate} and pay{" "}
          <NumberBox label="Paid each month" className="w-30" cents limit={1_000_000} value={own.pay_cents} onChange={(pay_cents) => setOwn({ pay_cents })} /> a month.
        </>
      ) : (
        <>
          I have <NumberBox label="Deposit" className="w-38" cents limit={property.price_cents / 100} value={deposit} onChange={(cents) => onChange(withPrice(inputs, property.price_cents, cents))} /> for the deposit, and the loan is at {rate}.
        </>
      )}
    </div>
  );
}
