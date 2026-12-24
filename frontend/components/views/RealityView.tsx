// @featuretrace:property-analysis — the reality check: today's rent, rate, costs and rules, with nothing growing
// Layer: frontend
// Data flow: Analysis.reality, Options.reference.rules -> RealityView -> page
// Related: backend/app/calculations/reality.py, backend/app/data/rules.json, frontend/components/Sentence.tsx
import Link from "next/link";
import type { ReactNode } from "react";
import type { Analysis, AnalysisRequest, Options } from "@/lib/api";
import { addMonths } from "@/lib/dates";
import { typicalCost } from "@/lib/defaults";
import { dollars, dollarsAndCents, duration, monthName, percent } from "@/lib/format";
import { isTypical } from "@/lib/quick";
import Sentence, { PLACES } from "../Sentence";

const WEEKS = 52;
const week = (cents: number) => dollars(cents / WEEKS);
const day = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric" });

/** One checked fact: the figure first, then what it means and where it comes from. */
function Fact({ figure, title, source, children }: { figure: string; title: string; source?: string | null; children: ReactNode }) {
  return (
    <li className="grid gap-x-8 gap-y-1 border-t border-line py-5 sm:grid-cols-[11rem_1fr]">
      <p className="text-2xl font-bold">{figure}</p>
      <div className="max-w-[58ch]">
        <h3 className="text-lg font-semibold">{title}</h3>
        <p>{children}</p>
        {source && <a className="text-button" href={source} target="_blank" rel="noreferrer">See the official page</a>}
      </div>
    </li>
  );
}

interface Props {
  options: Options;
  inputs: AnalysisRequest;
  analysis: Analysis;
  onChange: (inputs: AnalysisRequest) => void;
  /** Open every input, for someone who has the real figures. */
  onDetails: () => void;
}

/** The first screen. One sentence in, one honest weekly figure out, then the rules that bear on it. */
export default function RealityView({ options, inputs, analysis, onChange, onDetails }: Props) {
  const { reality: now, upfront } = analysis;
  const { rules } = options.reference;
  const { dwelling, state } = inputs.property;
  const place = options.states.find((each) => each.id === state)!;
  const owns = analysis.as_of.started || inputs.loans[0].statement !== null;
  const rule = rules.rent_rises[state];
  const flow = now.cash_cents;
  const even = Math.abs(flow) < 50 * WEEKS;
  const typical = new Set(inputs.cost_lines.filter((line) => isTypical(line, typicalCost(options, dwelling, line.id))).map((line) => line.id));
  const guessed = now.costs.some((cost) => typical.has(cost.id));
  const landGuessed = inputs.property.land_value_cents === null && inputs.property.block_value_cents === null && inputs.land_tax.annual_cents === null && !(analysis.as_of.tax_year in inputs.land_tax.actuals);
  const totalInterest = now.needed_cents * now.months_left - now.balance_cents;
  const lent = inputs.loans.length === 1 && !now.interest_only; // the parts of a split loan end at different times
  const short = now.needed_cents - now.repayment_cents;
  const borrowed = analysis.loan.lvr;
  const rate = `${percent(now.annual_rate)}`;

  return (
    <div className="space-y-14">
      <Sentence options={options} inputs={inputs} analysis={analysis} onChange={onChange} onDetails={onDetails} />

      <section aria-labelledby="view-heading" className="grid gap-x-16 gap-y-8 lg:grid-cols-2">
        <div>
        <h1 id="view-heading" tabIndex={-1} className="headline max-w-[16ch]" aria-live="polite">
          {even ? `This ${dwelling} pays for itself` : `This ${dwelling} ${owns ? "" : "would "}${flow < 0 ? "cost" : "pay"}${owns ? "s" : ""} you ${week(Math.abs(flow))} a week`}
        </h1>
        <p className="mt-4 max-w-[60ch] text-lg">
          {now.losses_wait
            ? "Tax doesn’t help here: from 1 July 2027 a loss on this home can’t reduce the tax on your wages."
            : now.tax_cents < 0
              ? now.after_tax_cents >= 0 ? <>After your tax return it&apos;s about <strong>{week(now.after_tax_cents)} a week</strong> in your pocket.</> : <>After your tax return it&apos;s about <strong>{week(-now.after_tax_cents)} a week</strong>. You pay the full amount first and get the rest back at tax time.</>
              : now.tax_cents > 0 && <>After tax it&apos;s about <strong>{week(Math.abs(now.after_tax_cents))} a week</strong> {now.after_tax_cents < 0 ? "out of your pocket" : "in your pocket"}.</>}
          {" "}This is today&apos;s rent, rate and costs. Nothing is assumed to grow.
        </p>
        </div>

        <div>
        <table className="w-full max-w-xl text-right">
          <caption className="sr-only">An ordinary week and year at today&apos;s figures</caption>
          <thead><tr className="text-sm text-slate"><td /><th scope="col" className="font-normal whitespace-nowrap">A week</th><th scope="col" className="w-28 font-normal">A year</th></tr></thead>
          <tbody>
            <tr className="font-semibold"><th scope="row" className="py-1.5 text-left">Rent</th><td>{week(now.rent_cents)}</td><td>{dollars(now.rent_cents)}</td></tr>
            <tr className="border-t border-line"><th scope="row" className="py-1.5 text-left font-normal">Loan interest at {rate}</th><td>{week(now.interest_cents)}</td><td>{dollars(now.interest_cents)}</td></tr>
            <tr><th scope="row" className="py-1.5 text-left font-normal">{now.principal_cents < 0 ? "Interest added to the loan" : <>Loan paid off <span className="hint">this part becomes yours</span></>}</th><td>{week(now.principal_cents)}</td><td>{dollars(now.principal_cents)}</td></tr>
            {[...now.costs].sort((a, b) => b.cents - a.cents).map((cost) => (
              <tr key={cost.id}>
                <th scope="row" className="py-1.5 text-left font-normal">{cost.label}{(typical.has(cost.id) || (cost.id === "land_tax" && landGuessed)) && <span className="hint"> {cost.id === "land_tax" ? "from a typical land value" : "typical"}</span>}</th>
                <td>{week(cost.cents)}</td><td>{dollars(cost.cents)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className={`border-t-2 border-ink font-semibold ${flow < 0 ? "text-manor" : "text-cottage"}`}>
              <th scope="row" className="py-2 text-left">{flow < 0 ? "You put in" : "Left for you"}</th><td>{week(Math.abs(flow))}</td><td>{dollars(Math.abs(flow))}</td>
            </tr>
          </tfoot>
        </table>
        {guessed && (
          <p className="mt-3 max-w-[60ch]">
            Lines marked typical are estimates for {dwelling === "apartment" || dwelling === "unit" ? `an ${dwelling}`.replace("an unit", "a unit") : `a ${dwelling}`}, not this one.{" "}
            {owns ? "Your bills have the real figures." : "The strata report, rates notice and contract have the real figures."}{" "}
            <button type="button" className="text-button" onClick={onDetails}>Enter the real ones</button>
          </p>
        )}
        </div>
      </section>

      <section aria-labelledby="facts-heading">
        <h2 id="facts-heading" className="mb-5">{owns ? "Where you stand" : "What you’re getting into"}</h2>
        <ul className="border-b border-line">
          {!owns && (
            <Fact figure={dollars(analysis.cash_needed_cents)} title="Cash you need to buy" source={place.duty_source}>
              Your deposit, {dollars(upfront.stamp_duty_cents)} stamp duty in {PLACES[state]}, and typical legal and loan fees.
              {borrowed > 0.8005 && upfront.lmi_cents === 0 && ` You’d borrow ${percent(borrowed, 0)} of the price. Above 80% lenders usually add mortgage insurance, which isn’t in this figure.`}
            </Fact>
          )}
          {now.balance_cents > 0 && (
            <Fact figure={`${dollars(now.needed_cents)} a month`} title={owns ? "What your loan needs" : "What the loan costs"}>
              {`That clears ${dollars(now.balance_cents)} by ${monthName(analysis.standing?.term_ends ?? addMonths(analysis.as_of.date, now.months_left))} if the rate stays at ${rate}.${lent ? ` You’d pay about ${dollars(Math.max(0, totalInterest))} in interest along the way.` : ""}`}
              {now.interest_only && ` You’re only paying interest for now, about ${dollars(now.repayment_cents)} a month. This is what it needs once that ends.`}
              {owns && !now.interest_only && short > 100 && ` You pay ${dollars(now.repayment_cents)}, which is ${dollars(short)} short, so expect the minimum to go up.`}
              {owns && analysis.standing && short < -100 && analysis.standing.finishes && ` You pay ${dollars(now.repayment_cents)}, so you’d finish in ${monthName(analysis.standing.finishes)}.`}
            </Fact>
          )}
          {now.balance_cents > 0 && (
            <Fact figure={`+${dollars(now.step_cents)} a month`} title={`For each ${percent(now.rate_step)} the rate goes up`} source={rules.lender_test.source}>
              Banks have to check that a new borrower could pay at {percent(now.tested_rate)}, which is {Math.round(rules.lender_test.buffer * 100)} points higher. That&apos;s {dollars(now.tested_cents)} a month.
              {owns ? " It applies to you if you refinance." : " If that’s out of reach, expect a smaller loan."}
            </Fact>
          )}
          {now.weekly_rent_cents > 0 && (
            <Fact figure={now.rent_rise.cap_rate === null ? `Every ${rule.every_months} months` : `${dollarsAndCents(now.rent_rise.most_cents!)} a week`} source={rule.source}
              title={now.rent_rise.cap_rate === null ? "How often the rent can go up" : "The most the rent could go up"}>
              {now.rent_rise.cap_rate === null
                ? `${PLACES[state].replace(/^the/, "The")} allows one rise every ${rule.every_months} months with ${rule.notice}’ notice. It sets no limit on the amount, but a tenant can challenge one that’s too high.`
                : `The ACT allows one rise every ${rule.every_months} months with ${rule.notice}’ notice, up to 110% of the rise in Canberra rents since the last increase. Over the year to ${monthName(`${rules.canberra_rents.month}-01`)} that makes ${percent(now.rent_rise.cap_rate)}. The tenant or the tribunal can agree to more.`}
              {owns && now.rent_rise.allowed_from && ` ${inputs.income.rent_changes.length ? "The" : "If it hasn’t gone up in the last year, the"} earliest date is ${day(now.rent_rise.allowed_from)}, with notice by ${day(now.rent_rise.notice_by!)}.`}
              {" "}No rise is counted above.
            </Fact>
          )}
          {now.rent_to_break_even_cents !== null && flow < 0 && (
            <Fact figure={`${dollars(now.rent_to_break_even_cents)} a week`} title="Rent that would cover everything">
              You {owns ? "get" : "expect"} {dollars(now.weekly_rent_cents)}. Each week the place sits empty costs you that {dollars(now.weekly_rent_cents)} as well.
            </Fact>
          )}
          <Fact figure={dollars(Math.abs(now.tax_cents))} title={now.losses_wait ? "Tax back from a loss" : now.tax_cents <= 0 ? "Tax you get back in an ordinary year" : "Tax to pay in an ordinary year"}
            source="https://www.ato.gov.au/negativegearing">
            {now.losses_wait
              ? "An established home contracted after 12 May 2026 keeps its losses for later rental profits or the sale. A new home’s loss can still reduce the tax on your wages. Choose “a new” at the top to compare."
              : `On a taxable ${now.taxable_cents < 0 ? "loss" : "profit"} of ${dollars(Math.abs(now.taxable_cents))}${now.depreciation_cents ? `, including ${dollars(now.depreciation_cents)} of depreciation` : ""}. It uses ${inputs.tax.owners.length > 1 ? "each owner’s" : "your"} tax rate, and leaves out once-only claims.`}{" "}
            <button type="button" className="text-button" onClick={onDetails}>{inputs.tax.owners.length > 1 ? "Check the tax rates" : inputs.tax.tax_rate === null ? "Check your income" : `Change the ${percent(inputs.tax.tax_rate, 0)} tax rate`}</button>
          </Fact>
        </ul>
        <p className="mt-4 max-w-[62ch] text-slate">
          Rules checked {day(rules.checked)}. Once-only bills, such as a special levy, aren&apos;t included. General information, not advice.
        </p>
      </section>

      {now.balance_cents > 0 && (
        <p>
          <Link className="action inline-flex items-center no-underline" href="/?view=what-if" scroll={false}>{owns ? "Pay it off sooner" : "See how to pay it off sooner"}</Link>
          <span className="ml-4 text-slate">Loan ends in {duration(now.months_left)} otherwise.</span>
        </p>
      )}
    </div>
  );
}
