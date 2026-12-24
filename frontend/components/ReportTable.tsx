// @featuretrace:property-analysis — the report table: column groups, open rows, totals, phone layout and CSV
// Layer: frontend
// Data flow: Column[], rows -> ReportTable -> views
// Related: frontend/lib/columns.ts, frontend/lib/export.ts
"use client";

import { Fragment, useState, type ReactNode } from "react";
import { show, totalOf, type Column } from "@/lib/columns";
import { download, toCsv } from "@/lib/export";
import { store, stored } from "@/lib/scenarios";

interface Props<Row> {
  /** Names the table, its CSV file and the remembered column choice. */
  id: string;
  caption: string;
  columns: Column<Row>[];
  rows: Row[];
  /** What a row opens to. */
  detail?: (row: Row) => ReactNode;
  /** The tax year of a row, which adds the 5, 10 or all years choice and the line at today. */
  yearOf?: (row: Row) => number;
  currentYear?: number;
  /** Rows to put a word beside, such as "Actual". */
  tag?: (row: Row) => string | null;
  chosen?: (row: Row) => boolean;
  onChoose?: (row: Row) => void;
  compact?: boolean;
}

/** A report. On a phone it shows two columns, and each row opens to the rest. */
export default function ReportTable<Row>({
  id, caption, columns, rows, detail, yearOf, currentYear = 0, tag, chosen, onChoose, compact = false,
}: Props<Row>) {
  const groups = [...new Set(columns.map((column) => column.group))].filter((group) => group !== "Main");
  const [on, setOn] = useState<string[]>(() => stored<string[]>(`property-calculator.columns.${id}`, []));
  const [open, setOpen] = useState<ReadonlySet<number>>(new Set());
  const [span, setSpan] = useState(10);
  const [help, setHelp] = useState<string | null>(null);

  const shown = columns.filter((column) => column.group === "Main" || on.includes(column.group));
  const from = yearOf ? Math.max(0, rows.findIndex((row) => yearOf(row) >= currentYear)) : 0;
  const all = !yearOf || span === 0 || rows.length <= span;
  const first = all ? 0 : Math.min(from, rows.length - span);
  const visible = all ? rows : rows.slice(first, first + span);
  const totals = visible.length > 1 && columns.some((column) => column.total);
  const phone = (column: Column<Row>, index: number) => (index === 0 || column.primary ? "" : "max-sm:hidden");

  const toggle = (row: number) => {
    const next = new Set(open);
    if (!next.delete(row)) next.add(row);
    setOpen(next);
  };
  const toggleGroup = (group: string) => {
    const next = on.includes(group) ? on.filter((each) => each !== group) : [...on, group];
    setOn(next);
    store(`property-calculator.columns.${id}`, next);
  };
  const amount = (column: Column<Row>, value: number | string | null) => {
    const text = show(column.kind, value);
    if (!column.signed || typeof value !== "number") return text;
    return <span className={value < 0 ? "text-manor" : "text-cottage"}>{value > 0 ? "+" : ""}{text}</span>;
  };

  return (
    <div className="min-w-0">
      <div className="no-print mb-3 flex flex-wrap items-center gap-2">
        {groups.length > 0 && <span className="hint max-sm:hidden">Also show</span>}
        {groups.map((group) => (
          <button key={group} type="button" className="action text-sm max-sm:hidden" aria-pressed={on.includes(group)} onClick={() => toggleGroup(group)}>
            {group}
          </button>
        ))}
        {yearOf && rows.length > 5 && (
          <label className="flex items-center gap-2 text-sm">
            Years
            <select className="field-box" value={span} onChange={(event) => setSpan(Number(event.target.value))}>
              <option value={5}>5</option>
              <option value={10}>10</option>
              <option value={0}>All</option>
            </select>
          </label>
        )}
        <button type="button" className="action text-sm sm:ml-auto" onClick={() => download(`${id}.csv`, toCsv(columns, rows))}>
          Download CSV
        </button>
      </div>
      {help && (
        <p role="status" className="mb-2 max-w-[62ch] border-l-4 border-wattle bg-white px-3 py-2">
          {columns.find((column) => column.id === help)?.help}
        </p>
      )}
      <div className={compact ? "relative overflow-x-auto" : "scroller relative max-h-[36rem] overflow-auto"} tabIndex={0} role="region" aria-label={caption}>
        <table className="w-full text-right whitespace-nowrap">
          <caption className="sr-only">{caption}</caption>
          <thead className="sticky top-0 z-2 bg-surface">
            <tr>
              {shown.map((column, index) => (
                <th key={column.id} scope="col" className={`border-b-2 border-ink px-3 py-2 font-semibold max-sm:px-1.5 max-sm:whitespace-normal ${index ? "" : "sticky-cell pl-0 text-left"} ${phone(column, index)}`}>
                  {column.label}
                  {column.help && (
                    <button type="button" className="ml-1.5 size-6 rounded-full border border-slate text-xs" aria-label={`What ${column.label.toLowerCase()} means`}
                      aria-expanded={help === column.id} onClick={() => setHelp(help === column.id ? null : column.id)}>
                      ?
                    </button>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((row, place) => {
              const index = first + place;
              const isOpen = open.has(index);
              const past = yearOf ? yearOf(row) < currentYear : false;
              const today = yearOf && place > 0 && yearOf(row) === currentYear;
              const word = tag?.(row);
              return (
                <Fragment key={index}>
                  <tr className={`border-b border-line ${past ? "text-slate" : ""} ${today ? "border-t-3 border-t-wattle" : ""} ${chosen?.(row) ? "bg-white font-semibold" : ""}`}>
                    {shown.map((column, at) =>
                      at === 0 ? (
                        <th key={column.id} scope="row" className="sticky-cell py-1 pr-3 text-left font-normal">
                          <button type="button" className={`mr-1.5 min-h-9 min-w-6 ${detail ? "" : "sm:hidden"}`} aria-expanded={isOpen}
                            aria-label={`${isOpen ? "Close" : "Open"} ${show(column.kind, column.value(row))}`} onClick={() => toggle(index)}>
                            <span aria-hidden>{isOpen ? "▾" : "▸"}</span>
                          </button>
                          {onChoose ? (
                            <button type="button" className="underline" aria-pressed={chosen?.(row)} onClick={() => onChoose(row)}>{show(column.kind, column.value(row))}</button>
                          ) : (
                            show(column.kind, column.value(row))
                          )}
                          {word && <span className="hint ml-2">{word}</span>}
                          {today && <span className="hint ml-2">Now</span>}
                        </th>
                      ) : (
                        <td key={column.id} className={`px-3 py-1 max-sm:px-1.5 ${phone(column, at)}`}>{amount(column, column.value(row))}</td>
                      ),
                    )}
                  </tr>
                  {isOpen && (
                    <tr className="border-b border-line">
                      <td colSpan={shown.length} className="py-3 text-left whitespace-normal">
                        <dl className="mb-3 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 px-2 sm:hidden">
                          {columns.filter((column, at) => at > 0 && !column.primary).map((column) => (
                            <Fragment key={column.id}>
                              <dt>{column.label}</dt>
                              <dd className="text-right">{amount(column, column.value(row))}</dd>
                            </Fragment>
                          ))}
                        </dl>
                        {detail?.(row)}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
          {totals && (
            <tfoot>
              <tr className="border-t-2 border-ink font-semibold">
                {shown.map((column, at) =>
                  at === 0 ? (
                    <th key={column.id} scope="row" className="sticky-cell py-2 pr-3 text-left max-sm:whitespace-normal">{all ? "Total" : `Total, ${visible.length} years shown`}</th>
                  ) : (
                    <td key={column.id} className={`px-3 py-2 max-sm:px-1.5 ${phone(column, at)}`}>
                      {column.total ? amount(column, totalOf(column, visible)) : ""}
                      {column.total === "last" && <span className="sr-only"> at the end</span>}
                    </td>
                  ),
                )}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}
