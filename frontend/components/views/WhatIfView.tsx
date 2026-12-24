// @featuretrace:property-analysis — try rates and payments without changing the saved property
// Layer: frontend
// Data flow: AnalysisRequest + trial -> analyse() -> WhatIfView -> page
// Related: frontend/components/views/FinishIn.tsx, frontend/lib/whatif.ts, frontend/app/page.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { analyse, ApiError, type Analysis, type AnalysisRequest } from "@/lib/api";
import { addMonths, today } from "@/lib/dates";
import { dollars, monthName, percent } from "@/lib/format";
import { interestFromNow, NO_TRIAL, taxShare, withTrial, type Trial } from "@/lib/whatif";
import { DateBox, EditableTable, NumberBox, NumberField, RateField } from "../Fields";
import FinishIn from "./FinishIn";

/** A separate place for guesses. The facts stay on the other views, and nothing here is saved. */
export default function WhatIfView({ analysis, inputs }: { analysis: Analysis; inputs: AnalysisRequest }) {
  const [trial, setTrial] = useState<Trial>(NO_TRIAL);
  const [tried, setTried] = useState<Analysis | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [homeRate, setHomeRate] = useState(0);
  const request = useMemo(() => withTrial(inputs, trial, today()), [inputs, trial]);
  const changed = trial.rates.length > 0 || trial.pay_cents > 0 || trial.once_cents > 0;

  useEffect(() => {
    if (!changed) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      analyse(request, controller.signal)
        .then((result) => { setTried(result); setProblem(null); })
        .catch((reason) => {
          if (!(reason instanceof DOMException && reason.name === "AbortError")) setProblem(reason instanceof ApiError ? reason.message : "Something went wrong. Try again.");
        });
    }, 150);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [request, changed]);

  const shown = changed && tried ? tried : analysis;
  const { as_of: now, loan } = analysis;
  if (!loan.paid_off) return <h1 id="view-heading" tabIndex={-1} className="headline">No loan to change</h1>;
  const set = (change: Partial<Trial>) => setTrial((old) => ({ ...old, ...change }));
  const setRate = (index: number, change: Partial<Trial["rates"][number]>) => set({ rates: trial.rates.map((row, i) => (i === index ? { ...row, ...change } : row)) });
  const year = Math.max(now.tax_year + 1, analysis.tax_years[0].tax_year);
  const afterTax = (each: Analysis) => each.tax_years.find((row) => row.tax_year === year)?.after_tax_cents ?? null;
  const highest = (each: Analysis) => Math.max(...each.months.required_cents.slice(now.started ? now.month : 0));
  const rows: [string, string, string][] = ([
    ["Loan finishes", (a) => (a.loan.paid_off ? monthName(a.loan.paid_off) : "–")],
    ["Interest from now", (a) => dollars(interestFromNow(a))],
    ["Highest minimum from now", (a) => dollars(highest(a))],
    [`Cash after tax, ${year - 1}–${String(year).slice(-2)}`, (a) => { const cents = afterTax(a); return cents === null ? "–" : dollars(cents); }],
  ] as [string, (a: Analysis) => string][]).map(([label, read]) => [label, read(analysis), read(shown)]);
  const saved = interestFromNow(analysis) - interestFromNow(shown);
  const share = taxShare(analysis);
  const here = now.annual_rate * 100_000;

  return (
    <div className="space-y-12">
      <header>
        <h1 id="view-heading" tabIndex={-1} className="headline">What if?</h1>
        <p className="mt-3 max-w-[62ch] text-lg">Try rates and payments that haven&apos;t happened. Your saved property and the other views keep to the facts.</p>
      </header>

      <section aria-labelledby="try-heading" className="max-w-xl space-y-5">
        <h2 id="try-heading">Try a change</h2>
        <EditableTable caption="The rate changes to" head={["From", "New rate"]} rows={trial.rates} max={20}
          cells={(row, index) => [
            <DateBox key="d" label="Date the rate changes" className="w-36" min={today()} value={row.date} onChange={(date) => setRate(index, { date })} />,
            <NumberBox key="r" label="New rate" className="w-24" suffix="%" limit={30} value={Math.round(row.rate * 1e4) / 100} onChange={(rate) => setRate(index, { rate: Math.round(rate * 1e4) / 1e6 })} />,
          ]}
          onRemove={(index) => set({ rates: trial.rates.filter((_, i) => i !== index) })}
          addLabel="Add a rate change"
          onAdd={() => {
            const last = trial.rates[trial.rates.length - 1];
            set({ rates: [...trial.rates, { date: addMonths(last?.date ?? today(), last ? 12 : 2), rate: Math.round(((last?.rate ?? now.annual_rate) - 0.0025) * 1e6) / 1e6 }] });
          }} />
        <NumberField label="I pay each month, from now" cents value={trial.pay_cents} onChange={(pay_cents) => set({ pay_cents })} max={1_000_000} hint="Leave at $0 to keep paying what you do now. The minimum is paid when that's more." />
        <NumberField label="One extra payment now" cents value={trial.once_cents} onChange={(once_cents) => set({ once_cents })} max={10_000_000} />
        {changed && <button type="button" className="text-button" onClick={() => { setTrial(NO_TRIAL); setProblem(null); }}>Clear and go back to the facts</button>}
      </section>

      {problem && <p role="alert" className="max-w-[62ch] border-l-4 border-manor bg-white px-4 py-3">{problem}</p>}

      <section aria-labelledby="result-heading" aria-live="polite">
        <h2 id="result-heading" className="mb-4">{!changed ? "As things stand" : saved >= 0 ? `Saves ${dollars(saved)} in interest` : `Costs ${dollars(-saved)} more in interest`}</h2>
        <table className="w-full max-w-2xl text-right">
          <caption className="sr-only">As things stand, and with your change</caption>
          <thead>
            <tr className="border-b-2 border-ink">
              <td />
              <th scope="col" className="py-2 pl-3">As things stand</th>
              {changed && <th scope="col" className="py-2 pl-3">What if</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, before, after]) => (
              <tr key={label} className="border-b border-line">
                <th scope="row" className="py-2 pr-3 text-left font-normal">{label}</th>
                <td className="pl-3">{before}</td>
                {changed && <td className="pl-3 font-semibold">{after}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {shown.finish_in.length > 0 && (
        <FinishIn rows={shown.finish_in} paidOff={shown.loan.paid_off!} rented={inputs.income.weekly_rent_cents > 0} started={now.started} trying={changed}
          monthly={inputs.loans.every((each) => each.frequency === "monthly")} onUse={(pay_cents) => set({ pay_cents })} />
      )}

      {inputs.income.weekly_rent_cents > 0 && (
        <section aria-labelledby="where-heading" className="max-w-xl space-y-4">
          <h2 id="where-heading">Where does extra money save more?</h2>
          <RateField label="Rate on the loan for your own home" value={homeRate} onChange={setHomeRate} max={20} hint="Leave at 0% if you don't have one." />
          <p>
            Each extra $1,000 paid here saves {dollars(here)} in interest over a year.{share > 0 && ` That interest is deductible, so after tax at about ${percent(share, 0)} it's worth ${dollars(here * (1 - share))}.`}
            {homeRate > 0 && ` On your home loan it saves ${dollars(homeRate * 100_000)}, because interest on your own home isn't deductible. ${homeRate > now.annual_rate * (1 - share) ? "Your home loan" : "This loan"} saves more.`}
          </p>
          <p className="text-slate">An offset account saves the same interest and the money stays yours. Money redrawn from this loan for private use makes part of its interest non-deductible. This is general information, not advice.</p>
        </section>
      )}
    </div>
  );
}
