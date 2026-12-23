// @featuretrace:property-analysis — the results side of the page
// Layer: frontend
// Data flow: Analysis -> Results -> page
// Related: frontend/app/page.tsx, frontend/components/RentLedger.tsx, frontend/components/Charts.tsx
import type { Analysis } from "@/lib/api";
import { dollars, dollarsAndCents, duration, monthName, percent } from "@/lib/format";
import Charts from "./Charts";
import RentLedger from "./RentLedger";
import Returns from "./Returns";
import { DataTable, Figure, signed } from "./Table";

/** The whole answer for one analysis, from the weekly cost to every repayment. */
export default function Results({ analysis, dwelling, newBuild }: { analysis: Analysis; dwelling: string; newBuild: boolean }) {
  const { loan, yields, years, stress, schedule } = analysis;
  const { actual, scheduled, without_changes: plain } = loan;
  const last = schedule[schedule.length - 1];
  const interestSaved = scheduled.total_interest_cents - actual.total_interest_cents;
  const monthsSaved = scheduled.months - actual.months;
  const interestAdded = scheduled.total_interest_cents - plain.total_interest_cents;

  return (
    <div className="space-y-14">
      <RentLedger year={years[0]} dwelling={dwelling} />

      <Returns analysis={analysis} newBuild={newBuild} />

      <section aria-labelledby="loan-heading">
        <h2 id="loan-heading">The loan</h2>
        {last ? (
          <>
            <dl className="mt-4 grid grid-cols-2 gap-x-8 gap-y-5 lg:grid-cols-4">
              <Figure label="Monthly repayment">{dollarsAndCents(actual.first_payment_cents)}</Figure>
              <Figure label="Total interest">{dollars(actual.total_interest_cents)}</Figure>
              <Figure label="Paid off">{monthName(last.date)}</Figure>
              <Figure label="Rate including fees">
                {loan.rate_including_fees === null ? "Fees exceed loan" : percent(loan.rate_including_fees)}
              </Figure>
              <Figure label="Loan to value">{percent(loan.lvr, 1)}</Figure>
              <Figure label="Gross yield">{percent(yields.gross)}</Figure>
              <Figure label="Net yield">{percent(yields.net)}</Figure>
              <Figure label="Highest repayment">{dollarsAndCents(actual.highest_payment_cents)}</Figure>
            </dl>
            <div className="mt-6 max-w-[62ch] space-y-2">
              {interestSaved > 0 && (
                <p>
                  Your extra repayments save {dollars(interestSaved)} in interest and clear the loan{" "}
                  {duration(monthsSaved)} sooner.
                </p>
              )}
              {interestAdded !== 0 && (
                <p>
                  Your rate changes {interestAdded > 0 ? "add" : "save"} {dollars(Math.abs(interestAdded))} in interest
                  over the full term.
                </p>
              )}
              {loan.lvr > 0.8005 && analysis.upfront.lmi_cents === 0 && (
                <p>Lenders usually charge mortgage insurance above 80% loan to value. Add your quote under Buying costs.</p>
              )}
            </div>
            <h3 className="mt-8 mb-2 text-lg font-semibold">If rates rise</h3>
            <DataTable
              caption="Repayments and first-year cash flow if rates rise"
              head={["Interest rate", "Monthly repayment", "Cash flow a year before tax"]}
              rows={stress.map((row, index) => [
                `${percent(row.annual_rate)}${index === 0 ? " now" : ""}`,
                dollars(row.monthly_payment_cents),
                signed(row.annual_cash_flow_cents),
              ])}
            />
          </>
        ) : (
          <p className="mt-2">No loan. You&apos;re buying this one outright.</p>
        )}
      </section>

      <section aria-labelledby="years-heading">
        <h2 id="years-heading" className="mb-6">
          Over the years
        </h2>
        <Charts years={years} breakEvenYear={analysis.break_even_year} />
        <details className="mt-10">
          <summary>Year by year</summary>
          <DataTable
            caption="Year by year projection"
            head={["Year", "Rent", "Strata", "Council", "Water", "Land tax", "Insurance", "Upkeep", "Management", "Bank fees", "Interest", "Principal", "Cash flow", "Total so far", "Property value", "Loan balance", "Equity"]}
            rows={years.map((y) => [
              y.year,
              ...[
                y.rent_cents, y.costs.strata_cents, y.costs.council_rates_cents, y.costs.water_sewerage_cents,
                y.costs.land_tax_cents, y.costs.insurance_cents, y.costs.maintenance_cents, y.costs.management_cents,
                y.costs.bank_fees_cents,
                y.interest_cents, y.principal_cents,
              ].map(dollars),
              signed(y.cash_flow_cents),
              signed(y.cumulative_cash_flow_cents),
              dollars(y.property_value_cents),
              dollars(y.loan_balance_cents),
              dollars(y.equity_cents),
            ])}
          />
        </details>
        <details className="mt-4">
          <summary>Every repayment</summary>
          <DataTable
            caption="Loan repayment schedule"
            head={["Month", "Date", "Rate", "Opening", "Interest", "Principal", "Repayment", "Closing"]}
            rows={schedule.map((r) => [
              r.month, monthName(r.date), percent(r.annual_rate), dollarsAndCents(r.opening_cents),
              dollarsAndCents(r.interest_cents), dollarsAndCents(r.principal_cents), dollarsAndCents(r.payment_cents),
              dollarsAndCents(r.closing_cents),
            ])}
          />
        </details>
      </section>

      <section aria-labelledby="rules-heading" className="max-w-[70ch] space-y-3 text-slate">
        <h2 id="rules-heading" className="text-ink">How tax is worked out</h2>
        <p>
          The figures are for one Australian resident who owns the whole property. They use 2026–27 tax rates, the lower
          first rate from July 2027, the low income tax offset and the 2% Medicare levy. Your other income and the tax
          brackets stay at today&apos;s level.
        </p>
        <p>
          Growth up to 1 July 2027 gets the 50% capital gains discount. Growth after that is reduced by inflation and taxed at
          30% or more. The first owner of a new build pays whichever method costs less.{" "}
          <a
            className="underline"
            href="https://budget.gov.au/content/factsheets/download/tax-explainers-negative-gearing-capital-gains-tax.pdf"
            target="_blank"
            rel="noreferrer"
          >
            Read the government&apos;s explainer
          </a>
          .
        </p>
        <p>
          Companies, trusts, super funds, foreign buyers and people on income support have different rules. Starting costs are
          typical amounts, so replace them with your own. This is general information, not tax or financial advice. Ask a
          registered tax agent before you buy.
        </p>
      </section>
    </div>
  );
}
