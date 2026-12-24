// @featuretrace:property-analysis — the result of selling in any year
// Layer: frontend
// Data flow: Analysis.tax_years[].sale -> SellingView -> page
// Related: frontend/lib/columns.ts, backend/app/calculations/returns.py
import type { Analysis, TaxYear } from "@/lib/api";
import { SELLING_COLUMNS } from "@/lib/columns";
import { dollars, duration, percent, taxYearName } from "@/lib/format";
import { ProfitChart } from "../Charts";
import ReportTable from "../ReportTable";
import { Figure, Lines, signed } from "../Table";
import YearPicker from "../YearPicker";

const rate = (value: number | null) => (value === null ? "n/a" : percent(value, 1));

function Breakdown({ row, cash }: { row: TaxYear; cash: number }) {
  const { sale } = row;
  return (
    <Lines caption={`How the profit is worked out for ${taxYearName(row.tax_year)}`}
      rows={[
        ["Sale price", sale.price_cents],
        ["Selling costs", -sale.selling_costs_cents],
        ["Loan repaid", -sale.loan_repaid_cents],
        [`Tax on selling (taxable gain ${dollars(sale.taxable_gain_cents)})`, -sale.tax_cents],
        ["Cash flow while you owned it, after tax", row.cumulative_cents],
        ...(sale.not_paid_cents ? [["The next repayment, which you don't make", sale.not_paid_cents] as [string, number]] : []),
        ["Cash you put in to buy", -cash],
      ]}
      total={[sale.profit_cents < 0 ? "Loss" : "Profit", sale.profit_cents]} />
  );
}

/** The slider, chart and table share one chosen year. */
export default function SellingView({ analysis, year, onYear }: { analysis: Analysis; year: number; onYear: (year: number) => void }) {
  const { tax_years: rows, cash_needed_cents: cash, as_of: now } = analysis;
  const found = rows.findIndex((row) => row.tax_year === year);
  const index = found < 0 ? rows.length - 1 : found;
  const row = rows[index];
  const { sale } = row;
  const months = rows.slice(0, index + 1).reduce((total, each) => total + each.months, 0);
  const ended = (each: TaxYear) => each.tax_year < now.tax_year;
  return (
    <div className="space-y-12">
      <header>
        <h1 id="view-heading" tabIndex={-1} className="headline max-w-[20ch]">
          Sell in {taxYearName(row.tax_year)} and you {sale.profit_cents < 0 ? "lose" : "make"} {dollars(Math.abs(sale.profit_cents))}
        </h1>
        <p className="mt-3 max-w-[62ch] text-lg">
          That&apos;s after {duration(months)}, all costs and tax. It&apos;s {dollars(Math.abs(sale.ahead_of_savings_cents))} {sale.ahead_of_savings_cents < 0 ? "less" : "more"} than putting
          the same money in savings.{ended(row) && " This year has already ended."}
        </p>
        <div className="mt-5 max-w-md">
          <YearPicker label="Sell at the end of" value={row.tax_year} onChange={onYear} years={rows.map((each) => ({ value: each.tax_year, label: `${taxYearName(each.tax_year)}${ended(each) ? " (ended)" : ""}` }))} />
          <input type="range" aria-label="Year you sell slider" min={0} max={rows.length - 1} value={index} onChange={(event) => onYear(rows[Number(event.target.value)].tax_year)} />
        </div>
        <dl className="mt-6 grid grid-cols-2 gap-x-8 gap-y-5 lg:grid-cols-4">
          <Figure label="Cash in hand">{dollars(sale.in_hand_cents)}</Figure>
          <Figure label="Return a year">{rate(sale.annual_return)}</Figure>
          <Figure label="A year after inflation">{rate(sale.real_annual_return)}</Figure>
          <Figure label="Profit in today's dollars">{signed(sale.profit_today_cents)}</Figure>
        </dl>
        {sale.offset_cents > 0 && <p className="mt-4">Cash in hand includes {dollars(sale.offset_cents)} from your offset account, which was yours all along.</p>}
      </header>
      <section aria-labelledby="worked-heading">
        <h2 id="worked-heading">How the profit is worked out</h2>
        <Breakdown row={row} cash={cash} />
      </section>
      <ProfitChart rows={rows} chosen={row.tax_year} onChoose={onYear} />
      <section aria-labelledby="each-heading">
        <h2 id="each-heading" className="mb-4">Selling in each year</h2>
        <ReportTable id="selling" caption="Result of selling at the end of each tax year" columns={SELLING_COLUMNS} rows={rows} yearOf={(each) => each.tax_year} currentYear={now.tax_year}
          tag={(each) => (ended(each) ? "Ended" : null)} chosen={(each) => each.tax_year === row.tax_year} onChoose={(each) => onYear(each.tax_year)} detail={(each) => <Breakdown row={each} cash={cash} />} />
      </section>
    </div>
  );
}
