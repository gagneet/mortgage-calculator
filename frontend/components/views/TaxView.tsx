// @featuretrace:property-analysis — what tax changes in each year
// Layer: frontend
// Data flow: Analysis.tax_years -> TaxView -> page
// Related: frontend/lib/columns.ts, backend/app/calculations/returns.py
import type { Analysis, AnalysisRequest } from "@/lib/api";
import { TAX_COLUMNS } from "@/lib/columns";
import { dollars, percent, taxYearName } from "@/lib/format";
import ReportTable from "../ReportTable";
import { Lines } from "../Table";
import YearPicker from "../YearPicker";

const DEDUCTIONS = {
  running_costs_cents: "Running costs", interest_cents: "Loan interest", loan_costs_cents: "Loan costs", building_cents: "Building",
  fixtures_cents: "Fixtures and furniture", stamp_duty_cents: "Stamp duty",
} as const;

interface Props {
  analysis: Analysis;
  inputs: AnalysisRequest;
  year: number;
  onYear: (year: number) => void;
}

/** The taxable result, deductions and rules for one tax year, then every year. */
export default function TaxView({ analysis, inputs, year, onYear }: Props) {
  const { tax_years: rows, losses_quarantined: waits, as_of: now } = analysis;
  const row = rows.find((each) => each.tax_year === year) ?? rows[0];
  const name = taxYearName(row.tax_year);
  const weekly = dollars((Math.abs(row.after_tax_cents) / row.months) * (12 / 52));
  const reports = inputs.tax.owners.some((owner) => owner.schedule?.length);
  return (
    <div className="space-y-12">
      <header className="space-y-5">
        <h1 id="view-heading" tabIndex={-1} className="headline max-w-[20ch]">
          {row.tax_cents < 0 ? `Tax gives you back ${dollars(-row.tax_cents)} in ${name}` : row.tax_cents > 0 ? `You pay ${dollars(row.tax_cents)} more tax in ${name}` : `No change to your tax in ${name}`}
        </h1>
        <YearPicker label="Tax year" value={row.tax_year} onChange={onYear} years={rows.map((each) => ({ value: each.tax_year, label: `${taxYearName(each.tax_year)}${each.tax_year === now.tax_year ? " (now)" : ""}` }))} />
        <p className="max-w-[62ch] text-lg">
          The property makes a taxable {row.taxable_cents < 0 ? "loss" : "profit"} of {dollars(Math.abs(row.taxable_cents))}. {row.after_tax_cents < 0 ? "It costs" : "It pays"} you {weekly} a
          week after tax.
        </p>
        <p className="max-w-[62ch]">
          {waits
            ? "This is an established home bought after 12 May 2026. From 1 July 2027 its losses can't reduce tax on your wages. They wait until the property makes a profit or you sell."
            : inputs.purchase.new_build
              ? "A new build keeps negative gearing, so its losses can reduce tax on your wages."
              : "The contract was signed by 12 May 2026, so losses can keep reducing tax on your wages until you sell."}
        </p>
      </header>

      <section aria-labelledby="deductions-heading">
        <h2 id="deductions-heading">How {name} is worked out</h2>
        <Lines caption={`Taxable result for ${name}`} total={[row.taxable_cents < 0 ? "Taxable loss" : "Taxable profit", row.taxable_cents]}
          rows={[["Rent", row.rent_cents], ...(Object.keys(DEDUCTIONS) as (keyof typeof DEDUCTIONS)[]).filter((key) => row.deductions[key]).map((key): [string, number] => [DEDUCTIONS[key], -row.deductions[key]])]} />
        {row.owners.length > 1 && (
          <Lines caption="Tax for each owner" total={["Tax for everyone", row.tax_cents]} rows={row.owners.map((owner, i): [string, number] => [`Owner ${i + 1}, ${percent(owner.share, 1)}`, owner.tax_cents])} />
        )}
        <h3 className="mt-8 text-lg font-semibold">Depreciation</h3>
        {reports && (
          <Lines caption="Depreciation for each owner" total={["Claimed by everyone", row.owners.reduce((sum, owner) => sum + owner.depreciation_cents, 0)]}
            rows={row.owners.map((owner, i): [string, number] => [`Owner ${i + 1}, ${percent(owner.share, 1)}`, owner.depreciation_cents])} />
        )}
        <p className="max-w-[62ch]">
          {reports
            ? "From each owner's own report. An owner without one claims their share of the whole property's."
            : inputs.tax.schedule.length
            ? "From your quantity surveyor's report. Years outside the report claim nothing."
            : inputs.tax.construction_cost_cents
              ? "Estimated at 2.5% a year of the building cost. A quantity surveyor's report gives the exact claim: paste it under Tax."
              : "No building cost is entered, so nothing is claimed for the building. A quantity surveyor's report gives the figure."}
        </p>
      </section>

      <section aria-labelledby="tax-years-heading">
        <h2 id="tax-years-heading" className="mb-4">Every tax year</h2>
        <ReportTable id="tax-by-year" caption="Rental income, deductions and tax for each tax year" columns={TAX_COLUMNS} rows={rows} yearOf={(each) => each.tax_year} currentYear={now.tax_year} />
      </section>

      <section aria-labelledby="rules-heading" className="max-w-[70ch] space-y-3 text-slate">
        <h2 id="rules-heading" className="text-ink">The rules used</h2>
        <p>
          The figures are for Australian residents. They use 2026–27 tax rates, the lower first rate from July 2027, the low income tax offset and the 2% Medicare levy. Other income and the
          tax brackets stay at today&apos;s level. Where you chose a tax rate, every dollar uses that rate.{inputs.tax.owners.length > 1 && " Each owner is taxed on their share. Land tax uses the scale for one owner, which may differ for joint owners in your state."}
        </p>
        <p>
          Growth up to 1 July 2027 gets the 50% capital gains discount. Growth after that is reduced by inflation and taxed at 30% or more. The first owner of a new build pays whichever method
          costs less.{" "}
          <a className="underline" href="https://budget.gov.au/content/factsheets/download/tax-explainers-negative-gearing-capital-gains-tax.pdf" target="_blank" rel="noreferrer">
            Read the government&apos;s explainer
          </a>.
        </p>
        <p>
          Companies, trusts, super funds, foreign buyers and people on income support have different rules. Starting costs are typical amounts, so replace them with your own. This is general
          information, not tax or financial advice. Ask a registered tax agent before you buy.
        </p>
      </section>
    </div>
  );
}
