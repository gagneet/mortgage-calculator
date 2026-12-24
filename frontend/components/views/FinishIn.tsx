// @featuretrace:property-analysis — what to pay a month to finish the loan in a chosen number of years
// Layer: frontend
// Data flow: Analysis.finish_in -> FinishIn -> WhatIfView
// Related: backend/app/calculations/payoff.py, frontend/components/views/WhatIfView.tsx
"use client";

import { useState } from "react";
import type { FinishRow } from "@/lib/api";
import { dollars, duration, monthName } from "@/lib/format";
import ReportTable from "../ReportTable";
import YearPicker from "../YearPicker";

const COMMON = [5, 6, 8, 10, 12, 15, 20, 25];
const START = 10;
/** Whole dollars, rounded up, so paying the amount shown is always enough. */
const upTo = (cents: number) => dollars(Math.ceil(cents / 100) * 100);

interface Props {
  rows: FinishRow[];
  paidOff: string;
  rented: boolean;
  started: boolean;
  monthly: boolean;
  /** Whether a trial is on, so the payment isn't what is really paid. */
  trying: boolean;
  onUse: (monthly_cents: number) => void;
}

/** Choose when to finish, and see the monthly payment, the extra and the interest saved. */
export default function FinishIn({ rows, paidOff, rented, started, monthly, trying, onUse }: Props) {
  const [wanted, setWanted] = useState(START);
  const row = rows.find((each) => each.years === wanted) ?? rows[rows.length - 1];
  const paying = row.monthly_cents - row.extra_cents;
  const shown = rows.filter((each) => COMMON.includes(each.years) || each.years === row.years);
  return (
    <section aria-labelledby="finish-heading">
      <h2 id="finish-heading" className="mb-4">Choose when to finish</h2>
      <YearPicker label="Finish in" value={row.years} onChange={setWanted} years={rows.map(({ years }) => ({ value: years, label: duration(years * 12) }))} />
      <p className="mt-4 max-w-[62ch] text-lg" aria-live="polite">
        Pay about <strong>{upTo(row.monthly_cents)} a month</strong> to finish in {monthName(row.date)}.{" "}
        {row.extra_cents > 0
          ? <>That&apos;s {upTo(row.extra_cents)} more than the {dollars(paying)} {trying ? "in your trial" : "you pay now"}, and saves {dollars(row.interest_saved_cents)} in interest.</>
          : <>{trying ? "Your trial already pays" : "You already pay"} {dollars(paying)}, which is enough.</>}
      </p>
      <p className="mb-4 mt-2 max-w-[62ch] text-slate">
        {started ? "Counted from your next repayment, on what you owe today." : "Counted from the first repayment."} {trying ? "With your trial" : "As things stand"}, the loan finishes in {monthName(paidOff)}.
        It uses the rates above.
        {!monthly && " This is one payment a month. Paying more often finishes slightly sooner."}
        {rented && " Less interest also means a smaller tax deduction, so the saving after tax is lower than shown."}
      </p>
      <button type="button" className="action mb-4" onClick={() => onUse(Math.ceil(row.monthly_cents / 100) * 100)}>Try {upTo(row.monthly_cents)} a month</button>
      <ReportTable<FinishRow> compact id="finish-in" caption="What to pay to finish in a number of years" rows={shown}
        chosen={(each) => each.years === row.years} onChoose={(each) => setWanted(each.years)}
        columns={[
          { id: "years", label: "Finish in", group: "Main", kind: "text", value: (r) => duration(r.years * 12) },
          { id: "date", label: "Last repayment", group: "Main", kind: "text", value: (r) => monthName(r.date) },
          { id: "monthly", label: "Pay a month", group: "Main", kind: "cents", primary: true, value: (r) => Math.ceil(r.monthly_cents / 100) * 100 },
          { id: "extra", label: "Extra a month", group: "Main", kind: "cents", primary: true, value: (r) => Math.ceil(r.extra_cents / 100) * 100 },
          { id: "interest", label: "Interest from now", group: "Main", kind: "cents", value: (r) => r.interest_cents },
          { id: "saved", label: "Interest saved", group: "Main", kind: "cents", value: (r) => r.interest_saved_cents },
        ]} />
    </section>
  );
}
