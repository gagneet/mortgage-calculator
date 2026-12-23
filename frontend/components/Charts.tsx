// @featuretrace:property-analysis — charts over the loan term
// Layer: frontend
// Data flow: Analysis.years -> Charts -> page
// Related: frontend/components/Results.tsx, frontend/lib/format.ts
"use client";

import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { TaxYear, Year } from "@/lib/api";
import { dollars, percent, shortDollars, taxYearName } from "@/lib/format";

const axis = { stroke: "var(--color-slate)", tickLine: false, axisLine: false, fontSize: 13 } as const;
const grid = <CartesianGrid vertical={false} stroke="var(--color-line)" />;
const xAxis = <XAxis dataKey="year" {...axis} minTickGap={24} tickFormatter={(year) => `Yr ${year}`} />;
const yAxis = <YAxis {...axis} width={64} tickFormatter={shortDollars} />;
const tooltip = (
  <Tooltip
    formatter={(value) => dollars(Number(value))}
    labelFormatter={(year) => `Year ${year}`}
    contentStyle={{ borderRadius: 4, border: "1px solid var(--color-line)", color: "var(--color-ink)" }}
    itemStyle={{ color: "var(--color-ink)" }}
    cursor={{ fill: "var(--color-line)", opacity: 0.4 }}
  />
);
const legend = <Legend verticalAlign="top" align="left" height={32} itemSorter={null} formatter={(name) => <span className="text-ink">{name}</span>} />;

function Frame({ title, note, children }: { title: string; note: string; children: React.ReactElement }) {
  return (
    <figure className="min-w-0">
      <figcaption>
        <h3 className="text-lg font-semibold">{title}</h3>
        <p className="mb-3 text-slate">{note}</p>
      </figcaption>
      <ResponsiveContainer width="100%" height={260}>
        {children}
      </ResponsiveContainer>
    </figure>
  );
}

/** Profit or loss after tax for each year the property could be sold. The selling table holds the same figures. */
export function ProfitChart({ rows }: { rows: TaxYear[] }) {
  const first = rows.find((row) => row.sale.profit_cents > 0);
  return (
    <Frame
      title="Profit by the year you sell"
      note={first ? `Selling first makes a profit in ${taxYearName(first.tax_year)}.` : "Selling never makes a profit during the loan term."}
    >
      <BarChart data={rows} accessibilityLayer>
        {grid}
        <XAxis dataKey="tax_year" {...axis} minTickGap={24} tickFormatter={taxYearName} />
        {yAxis}
        <Tooltip
          formatter={(value) => dollars(Number(value))}
          labelFormatter={(year) => `Sold in ${taxYearName(Number(year))}`}
          contentStyle={{ borderRadius: 4, border: "1px solid var(--color-line)", color: "var(--color-ink)" }}
          itemStyle={{ color: "var(--color-ink)" }}
          cursor={{ fill: "var(--color-line)", opacity: 0.4 }}
        />
        <ReferenceLine y={0} stroke="var(--color-ink)" />
        <Bar dataKey="sale.profit_cents" name="Profit" maxBarSize={22} isAnimationActive={false}>
          {rows.map((row) => (
            <Cell key={row.tax_year} fill={row.sale.profit_cents < 0 ? "var(--color-manor)" : "var(--color-cottage)"} />
          ))}
        </Bar>
      </BarChart>
    </Frame>
  );
}

/** Cash flow, rent against costs, equity and repayment charts over the loan term. The yearly table holds the same figures. */
export default function Charts({ years, breakEvenYear }: { years: Year[]; breakEvenYear: number | null }) {
  const last = years[years.length - 1];
  const firstPaid = years[0].interest_cents + years[0].principal_cents;
  return (
    <div className="space-y-12">
      <Frame
        title="Cash in or out of your pocket, before tax"
        note={
          breakEvenYear === null
            ? "Rent never covers the outgoings during the loan term."
            : breakEvenYear === 1
              ? "Rent covers the outgoings from the first year."
              : `Rent first covers the outgoings in year ${breakEvenYear}.`
        }
      >
        <BarChart data={years} accessibilityLayer>
          {grid}
          {xAxis}
          {yAxis}
          {tooltip}
          <ReferenceLine y={0} stroke="var(--color-ink)" />
          <Bar dataKey="cash_flow_cents" name="Cash flow" maxBarSize={22} isAnimationActive={false}>
            {years.map((year) => (
              <Cell key={year.year} fill={year.cash_flow_cents < 0 ? "var(--color-manor)" : "var(--color-cottage)"} />
            ))}
          </Bar>
        </BarChart>
      </Frame>
      <Frame title="Rent against costs" note="Costs include loan interest but not the principal you repay.">
        <BarChart data={years} accessibilityLayer>
          {grid}
          {xAxis}
          {yAxis}
          {tooltip}
          {legend}
          <Bar dataKey="rent_cents" name="Rent" fill="var(--color-series-1)" maxBarSize={12} isAnimationActive={false} />
          <Bar
            dataKey={(year: Year) => year.total_costs_cents + year.interest_cents}
            name="Costs and interest"
            fill="var(--color-series-2)"
            maxBarSize={12}
            isAnimationActive={false}
          />
        </BarChart>
      </Frame>
      <div className="grid gap-12 xl:grid-cols-2 xl:gap-8">
        <Frame title="What you own and what you owe" note={`${dollars(last.equity_cents)} of equity after year ${last.year}.`}>
          <LineChart data={years} accessibilityLayer>
            {grid}
            {xAxis}
            {yAxis}
            {tooltip}
            {legend}
            <Line dataKey="property_value_cents" name="Property value" stroke="var(--color-series-1)" strokeWidth={2} dot={false} isAnimationActive={false} />
            <Line dataKey="loan_balance_cents" name="Loan balance" stroke="var(--color-series-2)" strokeWidth={2} dot={false} isAnimationActive={false} />
          </LineChart>
        </Frame>
        <Frame title="Where your repayments go" note={firstPaid ? `Interest is ${percent(years[0].interest_cents / firstPaid, 0)} of what you repay in the first year.` : "No loan to repay."}>
          <BarChart data={years} accessibilityLayer>
            {grid}
            {xAxis}
            {yAxis}
            {tooltip}
            {legend}
            <Bar dataKey="interest_cents" name="Interest" stackId="loan" fill="var(--color-series-6)" stroke="white" maxBarSize={22} isAnimationActive={false} />
            <Bar dataKey="principal_cents" name="Principal" stackId="loan" fill="var(--color-series-7)" stroke="white" maxBarSize={22} isAnimationActive={false} />
          </BarChart>
        </Frame>
      </div>
    </div>
  );
}
