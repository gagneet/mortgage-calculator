// @featuretrace:property-analysis — what the weekly rent covers and where it runs out
// Layer: frontend
// Data flow: one Analysis.years row -> RentLedger -> Overview
// Related: frontend/components/views/Overview.tsx, frontend/lib/format.ts
import type { Year } from "@/lib/api";
import { dollars } from "@/lib/format";

const WEEKS = 52;

const NAMED = ["strata_cents", "council_rates_cents", "water_sewerage_cents", "land_tax_cents"];

/** One year as a typical week: what the rent covers, in order, and where it runs out. `when` says which year. */
export default function RentLedger({ year, dwelling, when }: { year: Year; dwelling: string; when: string }) {
  const costs = (name: string) => year.costs[name] ?? 0;
  const items = [
    { label: "Strata levies", cents: costs("strata_cents") },
    { label: "Council rates", cents: costs("council_rates_cents") },
    { label: "Water and sewerage", cents: costs("water_sewerage_cents") },
    { label: "Land tax", cents: costs("land_tax_cents") },
    {
      label: "Insurance, upkeep, management and other costs",
      cents: year.total_costs_cents - NAMED.reduce((sum, name) => sum + costs(name), 0),
    },
    { label: "Loan interest", cents: year.interest_cents },
    { label: "Loan principal", cents: year.principal_cents + Math.max(0, year.lump_sum_cents) },
  ].map((item, index) => ({ ...item, color: `var(--color-series-${index + 1})` }));

  const out = items.reduce((total, item) => total + item.cents, 0);
  const scale = Math.max(out, year.rent_cents, 1);
  const weekly = (cents: number) => dollars(cents / WEEKS);
  const flow = year.cash_flow_cents;

  // Which item the rent runs out in.
  const running = items.map((_, index) => items.slice(0, index + 1).reduce((total, item) => total + item.cents, 0));
  const short = items[running.findIndex((total) => total > year.rent_cents)];

  return (
    <section aria-labelledby="view-heading">
      <h1 id="view-heading" tabIndex={-1} className="headline max-w-[18ch]">
        {Math.abs(flow) < 100 * WEEKS / 2
          ? `This ${dwelling} pays for itself`
          : flow < 0
            ? `This ${dwelling} costs you ${weekly(-flow)} a week`
            : `This ${dwelling} pays you ${weekly(flow)} a week`}
      </h1>
      <p className="mt-3 max-w-[62ch] text-lg">
        Before tax in {when}, rent brings in {weekly(year.rent_cents)} a week after vacancies and {weekly(out)} goes out.
        {short && year.rent_cents > 0 && ` The rent runs out partway through the ${short.label.toLowerCase()}.`}
      </p>

      <div className="relative mt-10" aria-hidden>
        <div className="flex h-16 gap-0.5">
          {items
            .filter((item) => item.cents > 0)
            .map((item) => (
              <div
                key={item.label}
                title={`${item.label}: ${weekly(item.cents)} a week`}
                className="h-full min-w-px transition-[flex-basis] duration-300 last:rounded-r"
                style={{ flexBasis: `${(item.cents / scale) * 100}%`, background: item.color }}
              />
            ))}
        </div>
        {year.rent_cents > 0 && (
          <div
            className="absolute -top-7 -bottom-2 border-r-3 border-ink transition-[width] duration-300"
            style={{ width: `${(year.rent_cents / scale) * 100}%` }}
          >
            <span className="absolute top-0 right-2 text-sm font-semibold whitespace-nowrap">
              Rent {weekly(year.rent_cents)}
            </span>
          </div>
        )}
      </div>

      <table className="mt-6 w-full max-w-xl">
        <caption className="sr-only">Outgoings for the year</caption>
        <thead>
          <tr className="text-right text-sm text-slate">
            <th className="text-left font-normal">Goes to</th>
            <th className="font-normal whitespace-nowrap">A week</th>
            <th className="font-normal">A year</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.label} className="text-right">
              <th scope="row" className="py-1 text-left font-normal">
                <span className="mr-2.5 inline-block size-3 rounded-xs" style={{ background: item.color }} />
                {item.label}
              </th>
              <td>{weekly(item.cents)}</td>
              <td className="w-28">{dollars(item.cents)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-ink text-right font-semibold">
            <th scope="row" className="py-1.5 text-left">
              Total
            </th>
            <td>{weekly(out)}</td>
            <td>{dollars(out)}</td>
          </tr>
        </tfoot>
      </table>
    </section>
  );
}
