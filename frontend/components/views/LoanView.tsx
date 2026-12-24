// @featuretrace:property-analysis — the loan as planned and as paid
// Layer: frontend
// Data flow: Analysis.loan, Analysis.months -> LoanView -> page
// Related: frontend/lib/columns.ts, frontend/components/Charts.tsx
import type { Analysis, AnalysisRequest } from "@/lib/api";
import { LOAN_COLUMNS, loanYears, repaymentColumns } from "@/lib/columns";
import { dollars, dollarsAndCents, duration, monthName, percent } from "@/lib/format";
import { rowsOf } from "@/lib/months";
import { BalanceChart, RepaymentChart } from "../Charts";
import ReportTable from "../ReportTable";
import Standing from "./Standing";
import { Figure, signed } from "../Table";

type StressRow = Analysis["stress"][number];

/** When the loan is paid off, what it costs, and every repayment. */
export default function LoanView({ analysis, inputs }: { analysis: Analysis; inputs: AnalysisRequest }) {
  const { loan, loans, months, stress, as_of: now, tax_years: years } = analysis;
  const { actual, scheduled, without_changes: plain } = loan;
  if (!loan.paid_off) {
    return (
      <div className="space-y-4">
        <h1 id="view-heading" tabIndex={-1} className="headline">No loan</h1>
        <p className="text-lg">You&apos;re buying this one outright.</p>
      </div>
    );
  }
  const interestSaved = scheduled.total_interest_cents - actual.total_interest_cents;
  const monthsSaved = scheduled.months - actual.months;
  const interestAdded = scheduled.total_interest_cents - plain.total_interest_cents;
  const daily = inputs.loans.some((each) => each.interest_basis === "daily" || each.frequency !== "monthly");
  const often = inputs.loans.length === 1 ? inputs.loans[0].frequency : "monthly";
  const extra = inputs.loans.some((each) => each.extra_monthly_cents || each.lump_sums.length || each.repayment_mode === "hold" || each.frequency !== "monthly" || each.statement);
  const rows = rowsOf(months);
  const interestOnly = stress.some((row) => row.interest_only_payment_cents !== null);

  return (
    <div className="space-y-12">
      <header>
        <h1 id="view-heading" tabIndex={-1} className="headline max-w-[20ch]">
          Cleared in {new Date(`${loan.paid_off}T00:00:00`).toLocaleDateString("en-AU", { month: "long", year: "numeric" })}
          {monthsSaved > 0 && `, ${duration(monthsSaved)} early`}
        </h1>
        <dl className="mt-8 grid grid-cols-2 gap-x-8 gap-y-5 lg:grid-cols-4">
          <Figure label="Required repayment">{dollarsAndCents(actual.required_payment_cents)}</Figure>
          <Figure label={often === "monthly" ? "What you pay a month" : "Paid in the first month"}>{dollarsAndCents(actual.first_payment_cents)}</Figure>
          {actual.payment_after_interest_only_cents !== null && <Figure label="After interest-only">{dollarsAndCents(actual.payment_after_interest_only_cents)}</Figure>}
          <Figure label="Highest month">{dollarsAndCents(actual.highest_payment_cents)}</Figure>
          <Figure label="Total interest">{dollars(actual.total_interest_cents)}</Figure>
          {loans.map((part, i) => (
            <Figure key={i} label={loans.length > 1 ? `Loan ${i + 1}, rate including fees` : "Rate including fees"}>
              {part.rate_including_fees === null ? "Fees exceed loan" : percent(part.rate_including_fees)}
            </Figure>
          ))}
          {loans.length > 1 && loans.map((part, i) => part.paid_off && <Figure key={`p${i}`} label={`Loan ${i + 1} cleared`}>{monthName(part.paid_off)}</Figure>)}
          {now.started && <Figure label="Owed today">{dollars(now.balance_cents)}</Figure>}
        </dl>
        <div className="mt-6 max-w-[62ch] space-y-2">
          {extra && interestSaved > 0 && (
            <p>
              Paying more than required saves {dollars(interestSaved)} in interest{monthsSaved > 0 && ` and clears the loan ${duration(monthsSaved)} sooner`}.
            </p>
          )}
          {loan.offset_saves_cents > 0 && <p>The offset saves {dollars(loan.offset_saves_cents)} in interest.{extra && " That's part of the saving above."}</p>}
          {interestAdded !== 0 && <p>Your rate changes {interestAdded > 0 ? "add" : "save"} {dollars(Math.abs(interestAdded))} in interest over the full term.</p>}
          {inputs.loans.some((each) => each.rate_changes.length > 0) && (
            <p>At each rate change the required repayment is worked out again from what you owe that day, as lenders do. Paying extra between changes doesn&apos;t alter it.</p>
          )}
          {often !== "monthly" && <p>{actual.payments} {often} repayments in all.</p>}
          {inputs.loans.some((each) => each.lump_sums.some((lump) => lump.amount_cents < 0)) && (
            <p>A redraw spent on something private makes part of the interest non-deductible. The tax figures here don&apos;t take that out, so ask a tax agent.</p>
          )}
        </div>
      </header>

      {analysis.standing && <Standing standing={analysis.standing} />}

      <BalanceChart rows={rows} today={now.date} planned={months.date.map((date, k) => ({ date, cents: months.scheduled_balance_cents[k] }))} />
      <RepaymentChart years={years} />

      <section aria-labelledby="repayments-heading">
        <h2 id="repayments-heading" className="mb-4">Repayments</h2>
        <ReportTable id="loan-by-year" caption="The loan by tax year" columns={LOAN_COLUMNS} rows={loanYears(rows)} yearOf={(row) => row.tax_year} currentYear={now.tax_year}
          tag={(row) => (row.rows.every((r) => r.actual) ? "Actual" : null)}
          detail={(row) => <ReportTable compact id={`repayments-${row.tax_year}`} caption="Months" columns={repaymentColumns(daily)} rows={row.rows}
            tag={(r) => (r.actual ? "Actual" : inputs.loans.length === 1 && inputs.loans[0].interest_only_months > 0 && rows.indexOf(r) === inputs.loans[0].interest_only_months ? "Principal starts" : null)} />} />
      </section>

      <section aria-labelledby="stress-heading">
        <h2 id="stress-heading" className="mb-2">If rates rise</h2>
        <p className="mb-4 max-w-[62ch] text-slate">
          {now.started ? `On the ${dollars(now.balance_cents)} owed today, over the months left.` : "On the full loan, over the full term."} Rent and costs are this year&apos;s, before tax.
        </p>
        <ReportTable<StressRow> compact id="if-rates-rise" caption="Repayments and yearly cash flow if rates rise" rows={stress}
          tag={(row) => (row === stress[0] ? "now" : null)}
          columns={[
            { id: "rate", label: "Interest rate", group: "Main", kind: "rate", value: (r) => r.annual_rate },
            ...(interestOnly ? [{ id: "only", label: "Interest only", group: "Main", kind: "cents", value: (r: StressRow) => r.interest_only_payment_cents } as const] : []),
            { id: "payment", label: interestOnly ? "Principal and interest" : "A month", group: "Main", kind: "cents", primary: true, value: (r) => r.monthly_payment_cents },
            { id: "flow", label: "Cash flow a year", group: "Main", kind: "cents", signed: true, primary: true, value: (r) => r.annual_cash_flow_cents },
          ]} />
        {interestOnly && <p className="mt-2 text-slate">Cash flow {signed(stress[0].annual_cash_flow_cents)} a year is on the interest-only repayment.</p>}
      </section>
    </div>
  );
}
