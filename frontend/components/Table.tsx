// @featuretrace:property-analysis — the figure, table and signed amount used across the results
// Layer: frontend
// Data flow: cents -> signed(), Figure, DataTable -> page
// Related: frontend/components/Results.tsx, frontend/components/Returns.tsx
import type { ReactNode } from "react";
import { dollars } from "@/lib/format";

/** One labelled result. Use inside a <dl>. */
export function Figure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-slate">{label}</dt>
      <dd className="text-xl font-semibold">{children}</dd>
    </div>
  );
}

/** A scrolling table with a fixed header. The caption is read out but not shown. */
export function DataTable({ caption, head, rows }: { caption: string; head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="max-h-[32rem] overflow-auto" tabIndex={0} role="region" aria-label={caption}>
      <table className="w-full text-right whitespace-nowrap">
        <caption className="sr-only">{caption}</caption>
        <thead className="sticky top-0 bg-surface">
          <tr>
            {head.map((title) => (
              <th key={title} scope="col" className="border-b-2 border-ink px-3 py-2 font-semibold first:pl-0 first:text-left">
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((cells, row) => (
            <tr key={row} className="border-b border-line">
              {cells.map((cell, column) => (
                <td key={column} className="px-3 py-1.5 first:pl-0 first:text-left">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Cents with a plus or minus sign, green for money in and red for money out. */
export const signed = (cents: number) => (
  <span className={cents < 0 ? "text-manor" : "text-cottage"}>
    {cents > 0 ? "+" : ""}
    {dollars(cents)}
  </span>
);
