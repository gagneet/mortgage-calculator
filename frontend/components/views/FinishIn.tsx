// @featuretrace:property-analysis — what to pay a month for every year the loan could finish in
// Layer: frontend
// Data flow: Analysis.finish_in -> FinishIn -> WhatIfView
// Related: backend/app/calculations/payoff.py, frontend/components/views/WhatIfView.tsx
import type { FinishRow } from "@/lib/api";
import { duration, monthName } from "@/lib/format";
import ReportTable from "../ReportTable";

const up = (cents: number) => Math.ceil(cents / 100) * 100;

/** Every finish date in one table. Choosing a year moves the slider to it. */
export default function FinishIn({ rows, chosen, onChoose }: { rows: FinishRow[]; chosen: number | null; onChoose: (years: number) => void }) {
  return (
    <ReportTable<FinishRow> compact id="finish-in" caption="What to pay to finish in a number of years" rows={rows}
      chosen={(each) => each.years === chosen} onChoose={(each) => onChoose(each.years)}
      columns={[
        { id: "years", label: "Finish in", group: "Main", kind: "text", value: (r) => duration(r.years * 12) },
        { id: "date", label: "Last repayment", group: "Main", kind: "text", value: (r) => monthName(r.date) },
        { id: "monthly", label: "Pay a month", group: "Main", kind: "cents", primary: true, value: (r) => up(r.monthly_cents) },
        { id: "extra", label: "Extra a month", group: "Main", kind: "cents", primary: true, value: (r) => up(r.extra_cents) },
        { id: "interest", label: "Interest from now", group: "Main", kind: "cents", value: (r) => r.interest_cents },
        { id: "saved", label: "Interest saved", group: "Main", kind: "cents", value: (r) => r.interest_saved_cents },
      ]} />
  );
}
