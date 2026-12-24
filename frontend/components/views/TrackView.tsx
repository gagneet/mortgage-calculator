// @featuretrace:property-analysis — the bank's statement against the plan
// Layer: frontend
// Data flow: statement rows -> reconcile() -> TrackView; rows -> onChange() -> AnalysisRequest.loans
// Related: backend/app/calculations/tracker.py, frontend/lib/paste.ts
"use client";

import { useEffect, useState } from "react";
import { ApiError, reconcile, type Actuals, type AnalysisRequest, type Loan, type Reconciled, type RowType, type Statement, type StatementRow } from "@/lib/api";
import { today } from "@/lib/dates";
import { dollars, dollarsAndCents, percent, taxYearName } from "@/lib/format";
import { parseStatement, type Parsed } from "@/lib/paste";
import { DateBox, DateField, EditableTable, NumberBox, NumberField } from "../Fields";
import { Figure } from "../Table";

const TYPES: Record<RowType, string> = {
  interest: "Interest", repayment: "Repayment", extra: "Extra payment", redraw: "Redraw", dishonour: "Dishonour", fee: "Fee", rate_change: "Rate change",
};
const ADDS: RowType[] = ["interest", "fee", "redraw", "dishonour"];
const day = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" });

function Import({ onUse }: { onUse: (rows: StatementRow[]) => void }) {
  const [read, setRead] = useState<Parsed<StatementRow> | null>(null);
  const [text, setText] = useState("");
  return (
    <div className="space-y-3">
      <label className="block">
        Import the bank&apos;s CSV file
        <input type="file" accept=".csv,text/csv" className="mt-1 block max-w-full" onChange={async (event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) setRead(parseStatement(await file.text()));
        }} />
      </label>
      <label className="block">
        Or paste rows, with their headings
        <textarea rows={3} className="field-box mt-1 block w-full max-w-xl font-mono text-sm" placeholder="Date,Description,Debit,Credit,Balance"
          value={text} onChange={(event) => { setText(event.target.value); setRead(event.target.value.trim() ? parseStatement(event.target.value) : null); }} />
      </label>
      {read && (
        <div role="status" className="border-l-4 border-wattle bg-white px-4 py-3">
          <p>
            {read.rows.length} rows found.{read.problems.length > 0 && ` Couldn't read ${read.problems.length}: ${read.problems.slice(0, 2).join("; ")}`}
          </p>
          {read.notes?.slice(0, 5).map((note, i) => <p key={i} className="text-slate">{note}</p>)}
          {(read.notes?.length ?? 0) > 5 && <p className="text-slate">And {read.notes!.length - 5} more lines with no amount.</p>}
          {read.rows.length > 0 && (
            <>
              <table className="my-2 text-sm">
                <caption className="text-left">The first {Math.min(10, read.rows.length)}</caption>
                <tbody>
                  {read.rows.slice(0, 10).map((row, i) => (
                    <tr key={i}><td className="pr-4">{day(row.date)}</td><td className="pr-4">{TYPES[row.type]}</td><td className="text-right">{row.rate === null ? dollarsAndCents(row.amount_cents) : percent(row.rate)}</td></tr>
                  ))}
                </tbody>
              </table>
              <p>
                These rows change the balance by {dollarsAndCents(read.rows.reduce((sum, row) => sum + (ADDS.includes(row.type) ? row.amount_cents : -row.amount_cents), 0))}
                {read.rows[read.rows.length - 1].balance_cents !== null && ` and the bank's last balance is ${dollarsAndCents(read.rows[read.rows.length - 1].balance_cents!)}`}.
              </p>
              <button type="button" className="action mt-2" onClick={() => { onUse(read.rows); setRead(null); setText(""); }}>Add these rows</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** The bank's yearly interest figure beside the rows that make it up. */
function Summaries({ years, given, onChange }: { years: Reconciled["interest_years"]; given: Actuals; onChange: (given: Actuals) => void }) {
  const drop = (year: number) => Object.fromEntries(Object.entries(given).filter(([key]) => key !== String(year)));
  return (
    <div className="max-w-xl">
      <EditableTable caption="Interest by tax year, on the day it's charged" head={["Year", "Your rows", "Bank's summary"]} rows={years}
        cells={(row) => [
          <span key="y">{taxYearName(row.tax_year)}</span>,
          <span key="r">{dollarsAndCents(row.charged_cents)}</span>,
          <NumberBox key="b" label={`Interest on the bank's summary for ${taxYearName(row.tax_year)}`} className="w-36" cents limit={100_000_000} value={given[row.tax_year] ?? 0}
            onChange={(cents) => onChange(cents ? { ...given, [row.tax_year]: cents } : drop(row.tax_year))} />,
        ]}
        note={(row) => {
          const apart = row.bank_cents === null ? 0 : row.charged_cents - row.bank_cents;
          if (Math.abs(apart) <= 100) return null;
          return `Your rows are ${dollarsAndCents(Math.abs(apart))} ${apart < 0 ? "less" : "more"} than the bank says. ${apart < 0 ? "An interest row may be missing." : "An interest row may be there twice or have the wrong date."}`;
        }}
        onRemove={(index) => onChange(drop(years[index].tax_year))} />
    </div>
  );
}

function Track({ loan, settled, onChange, onBankInterest }: {
  loan: Loan; settled: string; onChange: (statement: Statement | null) => void; onBankInterest: (given: Actuals) => void;
}) {
  const [result, setResult] = useState<Reconciled | null>(null);
  const [error, setError] = useState<string | null>(null);
  const said = loan.statement;

  useEffect(() => {
    if (!loan.statement) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      reconcile(loan, controller.signal).then((next) => { setResult(next); setError(null); }).catch((reason) => {
        if (reason instanceof ApiError) setError(reason.message);
      });
    }, 150);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [loan]);

  if (!said) {
    return (
      <div className="space-y-4">
        <p className="max-w-[62ch]">
          Enter what the bank really charged and what you really paid. The page checks the interest, shows how far ahead you are, and starts its projection from your real balance. The rows are
          saved in this browser only.
        </p>
        <button type="button" className="action" onClick={() => onChange({ opened: settled, opening_cents: loan.amount_cents + (loan.lmi_borrowed ? loan.lmi_cents : 0), rows: [] })}>Start tracking</button>
      </div>
    );
  }
  const rows = said.rows;
  const byDate = (next: StatementRow[]) => [...next].sort((a, b) => a.date.localeCompare(b.date));
  const setRows = (next: StatementRow[]) => onChange({ ...said, rows: next });
  const set = (index: number, change: Partial<StatementRow>) => setRows(rows.map((row, i) => (i === index ? { ...row, ...change } : row)));
  // The API sorts by date with interest first, so match its checks to rows in the same order.
  const order = rows.map((_, i) => i).sort((a, b) => rows[a].date.localeCompare(rows[b].date) || Number(rows[a].type !== "interest") - Number(rows[b].type !== "interest") || a - b);
  const checked = result?.rows.length === rows.length ? new Map(order.map((row, place) => [row, result.rows[place]])) : new Map();
  const flagged = result?.rows.filter((row) => row.interest_differs || row.balance_differs).length ?? 0;

  return (
    <div className="space-y-8">
      {error && <p role="alert" className="border-l-4 border-manor bg-white px-4 py-3">{error}</p>}
      {result && (
        <>
          <dl className="grid grid-cols-2 gap-x-8 gap-y-5 lg:grid-cols-4">
            <Figure label="Balance">{dollarsAndCents(result.balance_cents)}</Figure>
            <Figure label="Principal paid">{dollars(result.principal_cents)}</Figure>
            <Figure label="Interest paid">{dollars(result.interest_cents)}</Figure>
            <Figure label={result.ahead_cents < 0 ? "Behind the bank's minimum" : "Ahead of the bank's minimum"}>{dollars(Math.abs(result.ahead_cents))}</Figure>
          </dl>
          <p className="max-w-[62ch]">
            {flagged ? `${flagged} ${flagged === 1 ? "row needs" : "rows need"} a look. They're marked below.` : rows.length ? "Every interest charge is within $1 of daily interest on the balance." : "Add rows from your statement to check them."}
          </p>
          {result.ignored_redraws.map((date) => (
            <p key={date} className="max-w-[62ch] border-l-4 border-manor bg-white px-4 py-3">The bank&apos;s interest doesn&apos;t show the redraw on {day(date)}. Either it didn&apos;t happen or a payment of about the same size is missing.</p>
          ))}
        </>
      )}
      <div className="max-w-md space-y-4">
        <DateField label="Statement starts" value={said.opened} min={settled} onChange={(opened) => onChange({ ...said, opened })} />
        <NumberField label="Balance that day" cents value={said.opening_cents} max={1_000_000_000} onChange={(opening_cents) => onChange({ ...said, opening_cents })} />
      </div>
      <Import onUse={(more) => setRows(byDate([...rows, ...more.filter((row) => row.date >= said.opened)]))} />
      <div className="scroller relative max-h-[40rem] overflow-auto" tabIndex={0} role="region" aria-label="Statement rows">
        <table className="w-full text-sm whitespace-nowrap">
          <caption className="sr-only">Statement rows</caption>
          <thead className="sticky top-0 z-2 bg-surface">
            <tr className="text-left">{["Date", "What", "Amount", "Balance", "Expected interest", "Difference", ""].map((head) => <th key={head} scope="col" className="border-b-2 border-ink py-2 pr-3">{head || <span className="sr-only">Remove</span>}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((row, index) => {
              const check: Reconciled["rows"][number] | undefined = checked.get(index);
              const odd = check?.interest_differs || check?.balance_differs;
              return (
                <tr key={index} className={`border-b border-line ${odd ? "bg-white" : ""}`}>
                  <td className="py-1 pr-3"><DateBox label="Date" className="w-36" min={said.opened} value={row.date} onChange={(date) => set(index, { date })} /></td>
                  <td className="pr-3">
                    <select aria-label="What" className="field-box" value={row.type}
                      onChange={(event) => { const type = event.target.value as RowType; set(index, { type, rate: type === "rate_change" ? loan.annual_rate : null, ...(type === "rate_change" ? { amount_cents: 0 } : {}) }); }}>
                      {(Object.keys(TYPES) as RowType[]).map((type) => <option key={type} value={type}>{TYPES[type]}</option>)}
                    </select>
                  </td>
                  <td className="pr-3">
                    {row.type === "rate_change"
                      ? <NumberBox label="New rate" className="w-32" suffix="%" limit={30} value={Math.round((row.rate ?? 0) * 1e4) / 100} onChange={(rate) => set(index, { rate: Math.round(rate * 1e4) / 1e6 })} />
                      : <NumberBox label="Amount" className="w-32" cents limit={100_000_000} value={row.amount_cents} onChange={(amount_cents) => set(index, { amount_cents })} />}
                  </td>
                  <td className="pr-3 text-right">{check && dollarsAndCents(check.running_cents)}{check?.balance_differs && <span className="block text-manor">Bank says {dollarsAndCents(row.balance_cents!)}</span>}</td>
                  <td className="pr-3 text-right">{check && check.expected_cents !== null && dollarsAndCents(check.expected_cents)}</td>
                  <td className={`pr-3 text-right ${check?.interest_differs ? "font-semibold text-manor" : ""}`}>{check && check.difference_cents !== null && `${check.difference_cents > 0 ? "+" : ""}${dollarsAndCents(check.difference_cents)}${check.interest_differs ? " check" : ""}`}</td>
                  <td><button type="button" className="icon-button" aria-label={`Remove row ${index + 1}`} onClick={() => setRows(rows.filter((_, i) => i !== index))}>×</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {result && result.interest_years.length > 0 && <Summaries years={result.interest_years} given={loan.bank_interest} onChange={onBankInterest} />}
      <div className="flex flex-wrap gap-4">
        <button type="button" className="action" disabled={rows.length >= 3000}
          onClick={() => setRows([...rows, { date: rows[rows.length - 1]?.date ?? said.opened, type: "repayment", amount_cents: 0, rate: null, balance_cents: null }])}>Add a row</button>
        <button type="button" className="action" onClick={() => setRows(byDate(rows))}>Sort by date</button>
        <button type="button" className="text-button" onClick={() => onChange(null)}>Stop tracking and remove these rows</button>
      </div>
      <p className="max-w-[62ch] text-slate">
        Expected interest is worked out each day at {percent(result?.annual_rate ?? loan.annual_rate)} on the balance, divided by 365. Add a rate change row when the bank changes your rate.
        {rows.length > 0 && rows[rows.length - 1].date > today() && " Some rows are dated in the future."}
      </p>
    </div>
  );
}

/** Statement rows for one part of the loan. */
export default function TrackView({ inputs, onChange }: { inputs: AnalysisRequest; onChange: (inputs: AnalysisRequest) => void }) {
  const [tab, setTab] = useState(0);
  const at = Math.min(tab, inputs.loans.length - 1);
  return (
    <div className="space-y-8">
      <h1 id="view-heading" tabIndex={-1} className="headline max-w-[20ch]">Is the bank right, and are you ahead?</h1>
      {inputs.loans.length > 1 && (
        <div className="flex gap-2">{inputs.loans.map((_, i) => <button key={i} type="button" className="action" aria-pressed={i === at} onClick={() => setTab(i)}>Loan {i + 1}</button>)}</div>
      )}
      <Track key={at} loan={inputs.loans[at]} settled={inputs.purchase.settlement_date}
        onBankInterest={(bank_interest) => onChange({ ...inputs, loans: inputs.loans.map((loan, i) => (i === at ? { ...loan, bank_interest } : loan)) })}
        onChange={(statement) => onChange({ ...inputs, loans: inputs.loans.map((loan, i) => (i === at ? { ...loan, statement, ...(statement ? { interest_basis: "daily" as const } : {}) } : loan)) })} />
    </div>
  );
}
