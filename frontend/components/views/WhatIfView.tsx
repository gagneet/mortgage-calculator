// @featuretrace:property-analysis — pay the loan off sooner: pick a finish date or an extra amount, and read one answer
// Layer: frontend
// Data flow: AnalysisRequest + trial -> analyse() -> WhatIfView -> page
// Related: frontend/components/views/FinishIn.tsx, frontend/lib/whatif.ts, frontend/app/page.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { analyse, ApiError, type Analysis, type AnalysisRequest } from "@/lib/api";
import { addMonths, today } from "@/lib/dates";
import { dollars, duration, monthName, percent } from "@/lib/format";
import { againstNow, interestFromNow, monthsFromNow, NO_TRIAL, taxShare, withTrial, type Trial } from "@/lib/whatif";
import { DateBox, EditableTable, NumberBox, NumberField, RateField } from "../Fields";
import FinishIn from "./FinishIn";

const upTo = (cents: number) => dollars(Math.ceil(cents / 100) * 100);

/** One thick line for each plan, on one scale, so the time saved can be seen. */
function Line({ label, months, longest, date, strong }: { label: string; months: number; longest: number; date: string; strong?: boolean }) {
  return (
    <div>
      <p className={strong ? "font-semibold" : "text-slate"}>{label}: {duration(months)}, to {date}</p>
      <div className={`mt-1 h-5 rounded-r transition-[width] duration-300 ${strong ? "bg-wattle" : "bg-mist"}`} style={{ width: `${Math.max(1, (months / longest) * 100)}%` }} />
    </div>
  );
}

/** Two questions, one slider, one answer. Nothing here changes the saved property. */
export default function WhatIfView({ analysis, inputs }: { analysis: Analysis; inputs: AnalysisRequest }) {
  const [goal, setGoal] = useState<"date" | "extra">("date");
  const [years, setYears] = useState(10);
  const [extra, setExtra] = useState(50_000);
  const [shift, setShift] = useState(0);
  const [trial, setTrial] = useState<Trial>(NO_TRIAL);
  const [tried, setTried] = useState<{ of: AnalysisRequest; result: Analysis; unchanged: Analysis | null } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [homeRate, setHomeRate] = useState(0);
  const { as_of: now, loan, reality } = analysis;
  const paying = reality.repayment_cents;

  const newRate = shift !== 0 || trial.rates.length > 0;
  // The plan, and the same rates with nothing else changed. A saving is the difference between the two.
  const [request, alone] = useMemo(() => {
    const rates = [...(shift ? [{ date: today(), rate: Math.max(0, Math.round((now.annual_rate + shift) * 1e6) / 1e6) }] : []), ...trial.rates];
    return [
      withTrial(inputs, { ...trial, rates, pay_cents: goal === "extra" ? paying + extra : 0 }, today()),
      rates.length ? withTrial(inputs, { ...NO_TRIAL, rates }, today()) : null,
    ];
  }, [inputs, trial, shift, goal, extra, paying, now.annual_rate]);
  const changed = goal === "extra" || newRate || trial.once_cents > 0;

  useEffect(() => {
    if (!changed) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      Promise.all([analyse(request, controller.signal), alone && analyse(alone, controller.signal)])
        .then(([result, unchanged]) => { setTried({ of: request, result, unchanged }); setProblem(null); })
        .catch((reason) => {
          if (!(reason instanceof DOMException && reason.name === "AbortError")) setProblem(reason instanceof ApiError ? reason.message : "Something went wrong. Try again.");
        });
    }, 120);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [request, alone, changed]);

  if (!loan.paid_off || !analysis.finish_in.length) {
    return (
      <div className="space-y-4">
        <h1 id="view-heading" tabIndex={-1} className="headline">Nothing left to pay off</h1>
        <p className="text-lg">{loan.paid_off ? "The loan has a year or less to go." : "This property has no loan."}</p>
      </div>
    );
  }

  const shown = changed && tried ? tried.result : analysis;
  const waiting = changed && tried?.of !== request;
  const unchanged = (changed && tried?.unchanged) || analysis;
  const rows = againstNow(shown.finish_in.length ? shown.finish_in : analysis.finish_in, paying, interestFromNow(unchanged));
  const row = rows.find((each) => each.years === years) ?? rows[rows.length - 1];
  const pays = goal === "date" ? row.monthly_cents : paying + extra;
  const ends = goal === "date" ? row.date : shown.loan.paid_off!;
  const months = goal === "date" ? row.years * 12 : monthsFromNow(shown);
  const interest = goal === "date" ? row.interest_cents : interestFromNow(shown);
  const usual = monthsFromNow(unchanged);
  const saved = interestFromNow(unchanged) - interest;
  const share = taxShare(analysis);
  const rented = inputs.income.weekly_rent_cents > 0;
  const more = pays - paying;
  const low = goal === "extra" && !shown.reality.interest_only && shown.reality.needed_cents > pays;
  const here = now.annual_rate * 100_000;
  const setRate = (index: number, change: Partial<Trial["rates"][number]>) => setTrial({ ...trial, rates: trial.rates.map((each, i) => (i === index ? { ...each, ...change } : each)) });

  return (
    <div className="space-y-12">
      <section aria-labelledby="view-heading" className="space-y-8">
        <div className="flex flex-wrap gap-2" role="group" aria-label="What do you want to choose?">
          <button type="button" className="action" aria-pressed={goal === "date"} onClick={() => setGoal("date")}>I want it gone by a date</button>
          <button type="button" className="action" aria-pressed={goal === "extra"} onClick={() => setGoal("extra")}>I can pay a bit extra</button>
        </div>

        {goal === "date" ? (
          <label className="block max-w-xl text-lg">
            Gone in <strong>{duration(row.years * 12)}</strong>
            <input type="range" className="mt-2" aria-label="Years until the loan is gone" min={1} max={rows[rows.length - 1].years} value={row.years} onChange={(event) => setYears(Number(event.target.value))} aria-valuetext={duration(row.years * 12)} />
          </label>
        ) : (
          <label className="block max-w-xl text-lg">
            <strong>{dollars(extra)}</strong> extra a month
            <input type="range" className="mt-2" aria-label="Extra a month" min={0} max={5000} step={50} value={extra / 100} onChange={(event) => setExtra(Number(event.target.value) * 100)} aria-valuetext={`${dollars(extra)} a month`} />
          </label>
        )}

        <div aria-live="polite" aria-busy={waiting} className={waiting ? "opacity-60" : undefined}>
          <h1 id="view-heading" tabIndex={-1} className="headline max-w-[18ch]">
            {goal === "date" ? `Pay ${upTo(pays)} a month and it’s gone in ${monthName(ends)}` : `It’s gone in ${monthName(ends)}${usual > months ? `, ${duration(usual - months)} sooner` : ""}`}
          </h1>
          <p className="mt-4 max-w-[60ch] text-lg">
            {goal === "date"
              ? more > 0 ? <>That&apos;s <strong>{upTo(more)} more</strong> than {now.started ? `the ${dollars(paying)} you pay now` : `the minimum of ${dollars(paying)}`}, or {upTo((more * 12) / 52)} a week.</> : <>{now.started ? "You already pay" : "The minimum is"} {dollars(paying)}, which is enough.</>
              : low ? <>You&apos;d start on {dollars(pays)} a month, but the loan needs about {dollars(shown.reality.needed_cents)}, so expect the minimum to go up.</> : <>You&apos;d pay {dollars(pays)} a month.</>}
            {saved > 0 && <> You&apos;d save <strong>{dollars(saved)}</strong> in interest{newRate && " compared with changing nothing at the same rate"}{rented && share > 0 && `, or about ${dollars(saved * (1 - share))} after losing the tax deduction at ${percent(share, 0)}`}.</>}
            {saved < 0 && <> You&apos;d still pay {dollars(-saved)} more interest than if you change nothing.</>}
          </p>
          <div className="mt-8 max-w-3xl space-y-4">
            <Line label="Your plan" months={months} longest={Math.max(months, usual)} date={monthName(ends)} strong />
            <Line label={now.started ? "If you change nothing" : "Paying the minimum"} months={usual} longest={Math.max(months, usual)} date={monthName(unchanged.loan.paid_off ?? loan.paid_off)} />
          </div>
        </div>
        {problem && <p role="alert" className="max-w-[62ch] border-l-4 border-manor bg-white px-4 py-3">{problem}</p>}
      </section>

      <section aria-labelledby="rate-heading" className="max-w-xl">
        <h2 id="rate-heading" className="mb-3">And if the rate moves?</h2>
        <label className="block text-lg">
          {shift ? <><strong>{percent(now.annual_rate + shift)}</strong> from your next repayment, {percent(Math.abs(shift))} {shift > 0 ? "higher" : "lower"}</> : <><strong>{percent(now.annual_rate)}</strong>, today&apos;s rate</>}
          <input type="range" className="mt-2" aria-label="Change in the interest rate" min={-3} max={3} step={0.25} value={shift * 100} onChange={(event) => setShift(Number(event.target.value) / 100)} aria-valuetext={percent(now.annual_rate + shift)} />
        </label>
        {shift !== 0 && <button type="button" className="text-button" onClick={() => setShift(0)}>Back to today&apos;s rate</button>}
      </section>

      <div className="space-y-2">
        <details>
          <summary>Every finish date side by side</summary>
          <FinishIn rows={rows} chosen={goal === "date" ? row.years : null} onChoose={(wanted) => { setGoal("date"); setYears(wanted); }} />
        </details>
        <details>
          <summary>A lump sum, or rate changes on dates</summary>
          <div className="max-w-xl space-y-5 py-4">
            <NumberField label="One extra payment now" cents value={trial.once_cents} onChange={(once_cents) => setTrial({ ...trial, once_cents })} max={10_000_000} />
            <EditableTable caption="The rate changes to" head={["From", "New rate"]} rows={trial.rates} max={20}
              cells={(each, index) => [
                <DateBox key="d" label="Date the rate changes" className="w-36" min={today()} value={each.date} onChange={(date) => setRate(index, { date })} />,
                <NumberBox key="r" label="New rate" className="w-24" suffix="%" limit={30} value={Math.round(each.rate * 1e4) / 100} onChange={(rate) => setRate(index, { rate: Math.round(rate * 1e4) / 1e6 })} />,
              ]}
              onRemove={(index) => setTrial({ ...trial, rates: trial.rates.filter((_, i) => i !== index) })}
              addLabel="Add a rate change"
              onAdd={() => {
                const last = trial.rates[trial.rates.length - 1];
                setTrial({ ...trial, rates: [...trial.rates, { date: addMonths(last?.date ?? today(), last ? 12 : 2), rate: Math.max(0, Math.round(((last?.rate ?? now.annual_rate) - 0.0025) * 1e6) / 1e6) }] });
              }} />
          </div>
        </details>
        {rented && (
          <details>
            <summary>Should it go on my home loan instead?</summary>
            <div className="max-w-xl space-y-4 py-4">
              <RateField label="Rate on the loan for your own home" value={homeRate} onChange={setHomeRate} max={20} />
              <p>
                An extra $1,000 here saves {dollars(here)} in interest over a year.{share > 0 && ` That interest is deductible, so it’s worth ${dollars(here * (1 - share))} after tax at ${percent(share, 0)}.`}
                {homeRate > 0 && ` On your home loan it saves ${dollars(homeRate * 100_000)}, because that interest isn’t deductible. ${homeRate > now.annual_rate * (1 - share) ? "Your home loan" : "This loan"} saves more.`}
              </p>
              <p className="text-slate">An offset account saves the same interest and the money stays yours. Money redrawn from this loan for private use makes part of its interest non-deductible. General information, not advice.</p>
            </div>
          </details>
        )}
      </div>
      <p className="text-slate">Counted from your next repayment. Nothing here changes your saved property.</p>
    </div>
  );
}
