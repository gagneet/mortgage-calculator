// @featuretrace:property-analysis — what it costs, the cash to buy, and every year
// Layer: frontend
// Data flow: Analysis -> Overview -> page
// Related: frontend/components/RentLedger.tsx, frontend/components/Charts.tsx, frontend/components/ReportTable.tsx
import type { Analysis, AnalysisRequest } from "@/lib/api";
import { costsUsed, repaymentColumns, yearColumns } from "@/lib/columns";
import { dollars, monthName, percent } from "@/lib/format";
import { rowsOf } from "@/lib/months";
import { CashChart, EquityChart, InterestAgainstGrowth } from "../Charts";
import RentLedger from "../RentLedger";
import ReportTable from "../ReportTable";
import { Figure, Lines } from "../Table";
import YearPicker from "../YearPicker";

const UPFRONT: Record<string, string> = {
  deposit_cents: "Deposit (price less loan)",
  stamp_duty_cents: "Stamp duty",
  registration_cents: "Title transfer fee",
  legal_cents: "Solicitor or conveyancer",
  inspection_cents: "Inspections",
  searches_cents: "Searches and certificates",
  adjustments_cents: "Settlement adjustments",
  loan_fees_cents: "Loan fees",
  lmi_cents: "Lenders mortgage insurance",
  lmi_borrowed_cents: "Insurance added to the loan",
  building_work_cents: "Building work",
  removable_items_cents: "New removable items",
  furnishings_cents: "Furnishings",
  rebate_cents: "Rebate",
};

const ordinal = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];

interface Props {
  analysis: Analysis;
  inputs: AnalysisRequest;
  /** Year of ownership shown at the top, or null for the current one. */
  year: number | null;
  onYear: (year: number) => void;
}

/** The first view: the weekly answer for one year of ownership, then the whole term. */
export default function Overview({ analysis, inputs, year, onYear }: Props) {
  const { years, tax_years: rows, as_of: now, upfront, loan, yields, months, minimum_warning: warning } = analysis;
  const chosen = Math.min(year ?? now.loan_year, years.length);
  const costs = costsUsed(months, inputs.cost_lines);
  const repayments = rowsOf(months);
  return (
    <div className="space-y-14">
      <div className="space-y-8">
        <RentLedger year={years[chosen - 1]} dwelling={inputs.property.dwelling} when={chosen <= 10 ? `the ${ordinal[chosen - 1]} year` : `year ${chosen}`} />
        <YearPicker label="Year of owning it" value={chosen} onChange={onYear}
          years={years.map(({ year: n }) => ({ value: n, label: `Year ${n}${now.started && n === now.loan_year ? " (now)" : ""}` }))} />
      </div>

      {warning && (
        <p role="status" className="max-w-[62ch] border-l-4 border-manor bg-white px-4 py-3">
          At {percent(warning.annual_rate)} the minimum is about {dollars(warning.required_cents)} a month. You pay {dollars(warning.paying_cents)}. The change shows from the repayment
          in {monthName(warning.date)}, and your lender confirms the amount and the date.
        </p>
      )}

      <section aria-labelledby="buy-heading">
        <h2 id="buy-heading">{dollars(analysis.cash_needed_cents)} cash to buy</h2>
        <Lines caption="Cash needed to buy" total={["Total", analysis.cash_needed_cents]}
          rows={Object.keys(UPFRONT).filter((key) => upfront[key]).map((key) => [UPFRONT[key], upfront[key]])} />
        {inputs.loans.some((each) => each.offset_cents > 0) && <p className="mt-3 max-w-[62ch]">Money in your offset account isn&apos;t counted here. It stays yours.</p>}
        {analysis.duty_deductible && upfront.stamp_duty_cents > 0 && (
          <p className="mt-3 max-w-[62ch]">
            ACT stamp duty is claimed as a deduction in the first tax year, because the land is leased. The property has to be available to rent from settlement.
          </p>
        )}
        <dl className="mt-8 grid grid-cols-2 gap-x-8 gap-y-5 lg:grid-cols-4">
          <Figure label="Loan to value">{percent(loan.lvr, 1)}</Figure>
          {loan.lvr_with_fees !== loan.lvr && <Figure label="With insurance added">{percent(loan.lvr_with_fees, 1)}</Figure>}
          <Figure label="Gross yield">{percent(yields.gross)}</Figure>
          <Figure label="Net yield">{percent(yields.net)}</Figure>
        </dl>
        {loan.lvr > 0.8005 && upfront.lmi_cents === 0 && (
          <p className="mt-4 max-w-[62ch]">Lenders usually charge mortgage insurance above 80% loan to value. Add your quote under Buying costs.</p>
        )}
      </section>

      <section aria-labelledby="years-heading">
        <h2 id="years-heading" className="mb-6">Over the years</h2>
        <div className="space-y-12">
          <CashChart years={rows} breakEven={analysis.break_even_tax_year} />
          <EquityChart years={rows} />
          <InterestAgainstGrowth years={rows} priceCents={inputs.property.price_cents} />
        </div>
        <details className="mt-10">
          <summary>See every year</summary>
          <p className="mb-3 max-w-[62ch] text-slate">Tax years, July to June. Open a year for its costs and months.</p>
          <ReportTable id="year-by-year" caption="Year by year" columns={yearColumns(costs)} rows={rows} yearOf={(row) => row.tax_year} currentYear={now.tax_year}
            tag={(row) => (row.actual ? "Actual" : null)}
            detail={(row) => (
              <div className="space-y-4 px-2">
                <Lines caption="Costs" rows={costs.map(({ id, label }): [string, number] => [label, row.costs[`${id}_cents`] ?? 0]).filter(([, cents]) => cents !== 0)} total={["Costs", row.total_costs_cents]} />
                {repayments.some((r) => r.tax_year === row.tax_year) && (
                  <ReportTable compact id={`repayments-${row.tax_year}`} caption="Months" columns={repaymentColumns(false)} rows={repayments.filter((r) => r.tax_year === row.tax_year)} />
                )}
              </div>
            )} />
        </details>
      </section>
    </div>
  );
}
