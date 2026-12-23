// @featuretrace:property-analysis — cash to buy, tax each year, and the result of selling
// Layer: frontend
// Data flow: Analysis.upfront, Analysis.tax_years -> Returns -> page
// Related: frontend/components/Results.tsx, frontend/components/Table.tsx, backend/app/calculations/returns.py
"use client";

import { useState } from "react";
import type { Analysis } from "@/lib/api";
import { dollars, duration, percent, taxYearName } from "@/lib/format";
import { ProfitChart } from "./Charts";
import { SelectField } from "./Fields";
import { DataTable, Figure, signed } from "./Table";

const UPFRONT: Record<keyof Analysis["upfront"], string> = {
  deposit_cents: "Deposit (price less loan)",
  stamp_duty_cents: "Stamp duty",
  legal_cents: "Solicitor or conveyancer",
  inspection_cents: "Inspections",
  registration_cents: "Title transfer fee",
  loan_fees_cents: "Loan fees",
  lmi_cents: "Lenders mortgage insurance",
  furnishings_cents: "Furnishings",
  rebate_cents: "Rebate",
};

const rate = (value: number | null) => (value === null ? "n/a" : percent(value, 1));

function Lines({ caption, rows, total }: { caption: string; rows: [string, number][]; total: [string, number] }) {
  return (
    <table className="mt-4 w-full max-w-xl text-right">
      <caption className="sr-only">{caption}</caption>
      <tbody>
        {rows.map(([label, cents]) => (
          <tr key={label}>
            <th scope="row" className="py-1 text-left font-normal">{label}</th>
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

/** Everything after tax: what it takes to buy, each tax year, and the profit if sold in a chosen year. */
export default function Returns({ analysis, newBuild }: { analysis: Analysis; newBuild: boolean }) {
  const { tax_years: rows, upfront, cash_needed_cents: cash, losses_quarantined: waits } = analysis;
  const [chosen, setChosen] = useState(10);
  const index = Math.min(chosen, rows.length - 1);
  const months = rows.slice(0, index + 1).reduce((total, row) => total + row.months, 0);
  const { sale, cumulative_cents: held } = rows[index];
  const year = rows[Math.min(1, rows.length - 1)]; // the first full tax year
  const weekly = (cents: number) => dollars((Math.abs(cents) / year.months) * (12 / 52));
  const name = taxYearName(year.tax_year);

  return (
    <>
      <section aria-labelledby="sell-heading">
        <h2 id="sell-heading">If you sell</h2>
        <div className="mt-4 max-w-md">
          <SelectField
            label="Sell at the end of"
            value={index}
            options={rows.map((row, i) => ({ value: i, label: taxYearName(row.tax_year) }))}
            onChange={setChosen}
          />
          <input
            type="range"
            aria-label="Year you sell slider"
            min={0}
            max={rows.length - 1}
            value={index}
            onChange={(event) => setChosen(Number(event.target.value))}
          />
        </div>
        <p className="mt-3 max-w-[62ch] text-lg">
          After {duration(months)} you&apos;d {sale.profit_cents < 0 ? "lose" : "make"}{" "}
          {dollars(Math.abs(sale.profit_cents))} after all costs and tax. That&apos;s{" "}
          {dollars(Math.abs(sale.ahead_of_savings_cents))} {sale.ahead_of_savings_cents < 0 ? "less" : "more"} than putting
          the same money in savings.
        </p>
        <dl className="mt-6 grid grid-cols-2 gap-x-8 gap-y-5 lg:grid-cols-4">
          <Figure label="Return on cash put in">{rate(sale.roi)}</Figure>
          <Figure label="Return a year">{rate(sale.annual_return)}</Figure>
          <Figure label="A year after inflation">{rate(sale.real_annual_return)}</Figure>
          <Figure label="Profit in today's dollars">{signed(sale.profit_today_cents)}</Figure>
        </dl>
        <Lines
          caption="How the profit is worked out"
          rows={[
            ["Sale price", sale.price_cents],
            ["Selling costs", -sale.selling_costs_cents],
            ["Loan repaid", -sale.loan_repaid_cents],
            [`Tax on selling (taxable gain ${dollars(sale.taxable_gain_cents)})`, -sale.tax_cents],
            ["Cash flow while you owned it, after tax", held],
            ["Cash you put in to buy", -cash],
          ]}
          total={[sale.profit_cents < 0 ? "Loss" : "Profit", sale.profit_cents]}
        />
        <div className="mt-10">
          <ProfitChart rows={rows} />
        </div>
        <details className="mt-6">
          <summary>Selling in each year</summary>
          <DataTable
            caption="Result of selling at the end of each tax year"
            head={["Sold in", "Sale price", "Selling costs", "Loan repaid", "Taxable gain", "Tax on selling", "Cash in hand", "Profit", "Return on cash", "Return a year", "After inflation", "Against savings"]}
            rows={rows.map(({ tax_year, sale: s }) => [
              taxYearName(tax_year), dollars(s.price_cents), dollars(s.selling_costs_cents), dollars(s.loan_repaid_cents),
              dollars(s.taxable_gain_cents), dollars(s.tax_cents), dollars(s.in_hand_cents), signed(s.profit_cents),
              rate(s.roi), rate(s.annual_return), rate(s.real_annual_return), signed(s.ahead_of_savings_cents),
            ])}
          />
        </details>
      </section>

      <section aria-labelledby="tax-heading">
        <h2 id="tax-heading">After tax</h2>
        <p className="mt-3 max-w-[62ch] text-lg">
          In {name} the property makes a taxable {year.taxable_cents < 0 ? "loss" : "profit"} of{" "}
          {dollars(Math.abs(year.taxable_cents))}
          {year.tax_cents < 0
            ? `, which cuts your tax by ${dollars(-year.tax_cents)}.`
            : year.tax_cents > 0
              ? `, which adds ${dollars(year.tax_cents)} to your tax.`
              : ", with no change to your tax."}{" "}
          {year.after_tax_cents < 0 ? "It costs" : "It pays"} you {weekly(year.after_tax_cents)} a week after tax.
        </p>
        <p className="mt-3 max-w-[62ch]">
          {waits
            ? "This is an established home bought after 12 May 2026. From 1 July 2027 its losses can't reduce tax on your wages. They wait until the property makes a profit or you sell."
            : newBuild
              ? "A new build keeps negative gearing, so its losses can reduce tax on your wages."
              : "The contract was signed by 12 May 2026, so losses can keep reducing tax on your wages until you sell."}
        </p>
        <details className="mt-4">
          <summary>Tax year by tax year</summary>
          <DataTable
            caption="Rental income, deductions and tax for each tax year"
            head={["Tax year", "Rent", "Running costs", "Interest", "Loan costs", "Building", "Fixtures and furniture", "Stamp duty", "Taxable result", "Tax", "Losses waiting", "Cash before tax", "Cash after tax", "Total so far"]}
            rows={rows.map((r) => [
              `${taxYearName(r.tax_year)}${r.months < 12 ? ` (${duration(r.months)})` : ""}`,
              ...[
                r.rent_cents, r.deductions.running_costs_cents, r.deductions.interest_cents, r.deductions.loan_costs_cents,
                r.deductions.building_cents, r.deductions.fixtures_cents, r.deductions.stamp_duty_cents, r.taxable_cents,
                r.tax_cents, r.waiting_losses_cents,
              ].map(dollars),
              signed(r.before_tax_cents),
              signed(r.after_tax_cents),
              signed(r.cumulative_cents),
            ])}
          />
        </details>
      </section>

      <section aria-labelledby="buy-heading">
        <h2 id="buy-heading">Cash you need to buy</h2>
        <Lines
          caption="Cash needed to buy"
          rows={(Object.keys(UPFRONT) as (keyof typeof UPFRONT)[])
            .filter((key) => upfront[key] !== 0)
            .map((key) => [UPFRONT[key], upfront[key]])}
          total={["Total", cash]}
        />
        {analysis.duty_deductible && upfront.stamp_duty_cents > 0 && (
          <p className="mt-3 max-w-[62ch]">
            ACT stamp duty is claimed as a deduction in the first tax year, because the land is leased. The property has to be
            available to rent from settlement.
          </p>
        )}
      </section>
    </>
  );
}
