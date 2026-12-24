// @featuretrace:property-analysis — the figure, simple lines and signed amount used across the results
// Layer: frontend
// Data flow: cents -> signed(), Figure, Lines -> views
// Related: frontend/components/ReportTable.tsx, frontend/components/views/Overview.tsx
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

/** A short list of amounts that add to a total. */
export function Lines({ caption, rows, total }: { caption: string; rows: [string, number][]; total: [string, number] }) {
  return (
    <table className="mt-4 w-full max-w-xl text-right">
      <caption className="sr-only">{caption}</caption>
      <tbody>
        {rows.map(([label, cents]) => (
          <tr key={label}>
            <th scope="row" className="py-1 pr-3 text-left font-normal">{label}</th>
            <td>{dollars(cents)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="border-t-2 border-ink font-semibold">
          <th scope="row" className="py-1.5 text-left">{total[0]}</th>
          <td>{dollars(total[1])}</td>
        </tr>
      </tfoot>
    </table>
  );
}

/** Cents with a plus or minus sign, green for money in and red for money out. */
export const signed = (cents: number) => (
  <span className={cents < 0 ? "text-manor" : "text-cottage"}>
    {cents > 0 ? "+" : ""}
    {dollars(cents)}
  </span>
);
