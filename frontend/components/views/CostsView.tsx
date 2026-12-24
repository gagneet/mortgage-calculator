// @featuretrace:property-analysis — one year's income and costs by month, and all years side by side
// Layer: frontend
// Data flow: Analysis.months -> monthTable() -> CostsView; real amounts -> onChange()
// Related: frontend/lib/months.ts, frontend/components/Charts.tsx
"use client";

import { useState } from "react";
import { looksOneOff, plannedCents } from "@/lib/actuals";
import type { Actuals, Analysis, AnalysisRequest, Forecast } from "@/lib/api";
import { lineLabel, type Column } from "@/lib/columns";
import { download, toCsv } from "@/lib/export";
import { dollars, monthName, taxYearName } from "@/lib/format";
import { monthTable, type MonthLine } from "@/lib/months";
import { CostBreakdown, MonthsChart } from "../Charts";
import { CheckField, NumberBox } from "../Fields";
import { signed } from "../Table";
import YearPicker from "../YearPicker";

interface Props {
  analysis: Analysis;
  inputs: AnalysisRequest;
  onChange: (inputs: AnalysisRequest) => void;
  year: number;
  onYear: (year: number) => void;
}

interface GridProps {
  caption: string;
  file: string;
  heads: string[];
  lines: (MonthLine & { label: string })[];
  net: MonthLine;
  /** The heading for the last two columns. Null leaves them out. */
  sums: boolean;
  onEdit?: (id: string) => void;
}

/** Lines down the side and months or years across. A phone shows one column at a time as a list. */
function Grid({ caption, file, heads, lines, net, sums, onEdit }: GridProps) {
  const [all, setAll] = useState(false);
  const [at, setAt] = useState(0);
  const empty = lines.filter((line) => line.total === 0 && line.cents.every((cents) => cents === 0)).length;
  const shown = all ? lines : lines.filter((line) => line.cents.some((cents) => cents !== 0));
  const column = Math.min(at, heads.length - 1);
  const name = (line: MonthLine & { label: string }) =>
    onEdit && !["net", "interest", "principal", "lump_sum", "letting", "bank_fees"].includes(line.id) ? (
      <button type="button" className="text-left underline" onClick={() => onEdit(line.id)}>{line.label}</button>
    ) : line.label;
  const columns: Column<MonthLine & { label: string }>[] = [
    { id: "label", label: "Line", group: "Main", kind: "text", value: (l) => l.label },
    ...heads.map((head, i): Column<MonthLine & { label: string }> => ({ id: head, label: head, group: "Main", kind: "cents", value: (l) => l.cents[i] })),
    ...(sums ? [{ id: "total", label: "Total", group: "Main", kind: "cents", value: (l: MonthLine) => l.total } as const, { id: "average", label: "Average", group: "Main", kind: "cents", value: (l: MonthLine) => l.average } as const] : []),
  ];

  return (
    <div>
      <div className="md:hidden">
        <div className="no-print mb-2 flex items-center justify-between gap-2">
          <button type="button" className="action" disabled={column === 0} onClick={() => setAt(column - 1)}>Previous</button>
          <strong aria-live="polite">{heads[column]}</strong>
          <button type="button" className="action" disabled={column === heads.length - 1} onClick={() => setAt(column + 1)}>Next</button>
        </div>
        <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5">
          {[...shown, { ...net, label: "Net" }].map((line) => (
            <div key={line.id} className={`contents ${line.id === "net" ? "font-semibold" : ""}`}>
              <dt>{name(line)}</dt>
              <dd className="text-right">{line.id === "net" ? signed(line.cents[column]) : dollars(line.cents[column])}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="scroller relative overflow-x-auto max-md:hidden" tabIndex={0} role="region" aria-label={caption}>
        <table className="w-full text-right text-sm whitespace-nowrap">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              <th scope="col" className="sticky-cell border-b-2 border-b-ink py-2 pr-3 text-left">Line</th>
              {[...heads, ...(sums ? ["Total", "Average"] : [])].map((head) => <th key={head} scope="col" className="border-b-2 border-ink px-2 py-2 font-semibold">{head}</th>)}
            </tr>
          </thead>
          <tbody>
            {shown.map((line) => (
              <tr key={line.id} className="border-b border-line">
                <th scope="row" className="sticky-cell py-1.5 pr-3 text-left font-normal">{name(line)}</th>
                {line.cents.map((cents, i) => <td key={i} className={`px-2 ${cents ? "" : "text-slate"}`}>{dollars(cents)}</td>)}
                {sums && <><td className="px-2 font-semibold">{dollars(line.total)}</td><td className="px-2">{dollars(line.average)}</td></>}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-ink font-semibold">
              <th scope="row" className="sticky-cell py-2 pr-3 text-left">Net</th>
              {net.cents.map((cents, i) => <td key={i} className="px-2">{signed(cents)}</td>)}
              {sums && <><td className="px-2">{signed(net.total)}</td><td className="px-2">{signed(net.average)}</td></>}
            </tr>
          </tfoot>
        </table>
      </div>
      <div className="no-print mt-3 flex flex-wrap items-center gap-3">
        {empty > 0 && <button type="button" className="text-button" onClick={() => setAll(!all)}>{all ? "Hide" : "Show"} {empty} empty {empty === 1 ? "line" : "lines"}</button>}
        <button type="button" className="action text-sm" onClick={() => download(`${file}.csv`, toCsv(columns, [...lines, { ...net, label: "Net" }]))}>Download CSV</button>
      </div>
    </div>
  );
}

/** Where the money goes, and a place to enter what a year really cost. */
export default function CostsView({ analysis, inputs, onChange, year, onYear }: Props) {
  const { months, tax_years: rows, as_of: now } = analysis;
  const [interest, setInterest] = useState(true);
  const [editing, setEditing] = useState<string | null>(null);
  const [page, setPage] = useState(() => Math.max(0, Math.floor(rows.findIndex((r) => r.tax_year >= now.tax_year) / 5)));
  const name = taxYearName(year);
  const { starts, lines, net } = monthTable(months, year);
  const label = (id: string) => lineLabel(id, inputs.cost_lines);
  const named = lines.map((line) => ({ ...line, label: label(line.id) }));
  // The lines the API leaves out are zero for the whole term.
  const missing = inputs.cost_lines.filter((line) => !lines.some((each) => each.id === line.id)).map((line) => ({ id: line.id, label: line.label, cents: starts.map(() => 0), total: 0, average: 0 }));
  const costs = named.filter((line) => !["rent", "principal", "lump_sum", ...(interest ? [] : ["interest"])].includes(line.id));
  const rent = lines[0];
  const out = starts.map((_, i) => lines.slice(1).reduce((sum, line) => sum + line.cents[i], 0));
  const spent = costs.reduce((sum, line) => sum - line.total, 0);

  const five = rows.slice(page * 5, page * 5 + 5);
  const tables = five.map((row) => monthTable(months, row.tax_year));
  const overYears = named.map((line, i) => {
    const cents = tables.map((table) => table.lines[i].total);
    return { ...line, cents, total: cents.reduce((a, b) => a + b, 0) };
  });

  const line = inputs.cost_lines.find((each) => each.id === editing);
  // Rent, the manager's fee and land tax keep their real amounts in their own sections.
  const own = editing === "rent" ? "income" : editing === "land_tax" ? "land_tax" : null;
  const { income } = inputs;
  const fee = editing === "management";
  const held = fee ? { actuals: income.management_actuals, forecast: income.management_forecast } : own ? inputs[own] : line;
  const actuals = held?.actuals;
  const forecast = held?.forecast;
  const change = (part: { actuals?: Actuals; forecast?: Forecast }) =>
    onChange(fee
      ? { ...inputs, income: { ...income, management_actuals: part.actuals ?? income.management_actuals, management_forecast: part.forecast ?? income.management_forecast } }
      : own
      ? { ...inputs, [own]: { ...inputs[own], ...part } }
      : { ...inputs, cost_lines: inputs.cost_lines.map((each) => (each.id === editing ? { ...each, ...part } : each)) });
  const setActual = (cents: number | null) => {
    const next: Actuals = { ...actuals };
    if (cents === null) delete next[year];
    else next[year] = cents;
    change({ actuals: next });
  };
  const real = actuals?.[year];
  const running = year >= now.tax_year;
  const nextYear = rows.some((row) => row.tax_year === year + 1) && editing
    ? Math.abs(monthTable(months, year + 1).lines.find((each) => each.id === editing)?.total ?? 0) : null;

  return (
    <div className="space-y-12">
      <header className="space-y-5">
        <h1 id="view-heading" tabIndex={-1} className="headline max-w-[20ch]">{name} costs {dollars(spent)}{interest ? "" : ", before interest"}</h1>
        <YearPicker label="Tax year" value={year} onChange={onYear} years={rows.map((row) => ({ value: row.tax_year, label: `${taxYearName(row.tax_year)}${row.tax_year === now.tax_year ? " (now)" : ""}` }))} />
        <CheckField label="Include loan interest" checked={interest} onChange={setInterest} />
      </header>
      <CostBreakdown name={name} costs={costs.map((each) => ({ label: each.label, cents: -each.total }))} />

      <section aria-labelledby="months-heading" className="space-y-6">
        <h2 id="months-heading">Income and costs by month</h2>
        <MonthsChart name={name} starts={starts} rent={rent.cents} out={out} />
        <p className="max-w-[62ch] text-slate">Bills show in the month they fall due. Choose the name of a line to enter what {name} really came to. Later years then grow from it, unless you say it was a one-off.</p>
        {editing && actuals && (
          <div className="flex flex-wrap items-center gap-3 border-l-4 border-wattle bg-white px-4 py-3" role="group" aria-label={`Real amount for ${label(editing)}`}>
            <span>{label(editing)} in {name}</span>
            <NumberBox key={`${editing}-${year}`} label={`Real ${label(editing).toLowerCase()} in ${name}`} cents limit={10_000_000}
              value={actuals[year] ?? Math.abs(lines.find((each) => each.id === editing)?.total ?? 0)} onChange={setActual} />
            {actuals[year] !== undefined && <button type="button" className="text-button" onClick={() => setActual(null)}>Go back to the estimate</button>}
            <button type="button" className="action" onClick={() => setEditing(null)}>Done</button>
            {real !== undefined && (
              <div className="w-full">
                <CheckField label="Use the latest real amount for later years" checked={forecast !== "planned"} onChange={(on) => change({ forecast: on ? "actual" : "planned" })} />
                {running && forecast !== "planned" && (
                  <CheckField label={`Count ${name} even though it hasn't ended`} checked={forecast === "actual_unfinished"} onChange={(on) => change({ forecast: on ? "actual_unfinished" : "actual" })} />
                )}
                {nextYear !== null && <p role="status">{taxYearName(year + 1)} is then {dollars(nextYear)}.</p>}
                {forecast !== "planned" && looksOneOff(real, plannedCents(inputs, editing, year)) && (
                  <p className="mt-2">
                    That&apos;s more than one and a half times the plan. Was this a one-off?{" "}
                    <button type="button" className="text-button" onClick={() => change({ forecast: "planned" })}>Yes, keep my plan for later years</button>
                  </p>
                )}
              </div>
            )}
          </div>
        )}
        <Grid caption={`Income and costs by month, ${name}`} file={`months-${year - 1}-${year}`} heads={starts.map((start) => monthName(start))} lines={[...named, ...missing]} net={net} sums onEdit={setEditing} />
      </section>

      <section aria-labelledby="all-heading" className="space-y-4">
        <h2 id="all-heading">All years, five at a time</h2>
        <div className="no-print flex gap-2">
          <button type="button" className="action" disabled={page === 0} onClick={() => setPage(page - 1)}>Earlier</button>
          <button type="button" className="action" disabled={(page + 1) * 5 >= rows.length} onClick={() => setPage(page + 1)}>Later</button>
        </div>
        <Grid caption="Income and costs by year" file="costs-by-year" heads={five.map((row) => taxYearName(row.tax_year))} lines={overYears} sums={false}
          net={{ id: "net", cents: tables.map((table) => table.net.total), total: 0, average: 0 }} />
      </section>
    </div>
  );
}
