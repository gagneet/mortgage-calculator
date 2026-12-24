// @featuretrace:property-analysis — every chart
// Layer: frontend
// Data flow: Analysis.tax_years, Analysis.months -> charts -> views
// Related: frontend/components/views/Overview.tsx, frontend/lib/format.ts
"use client";

import { Bar, BarChart, CartesianGrid, Cell, LabelList, Legend, Line, LineChart, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { TaxYear } from "@/lib/api";
import { dollars, monthName, percent, shortDollars, taxYearName } from "@/lib/format";
import type { MonthRow } from "@/lib/months";
import type { PlanRow } from "@/lib/savings";

const axis = { stroke: "var(--color-slate)", tickLine: false, axisLine: false, fontSize: 13 } as const;
const grid = <CartesianGrid vertical={false} stroke="var(--color-line)" />;
const xAxis = <XAxis dataKey="tax_year" {...axis} minTickGap={24} tickFormatter={taxYearName} />;
const yAxis = <YAxis {...axis} width={64} tickFormatter={shortDollars} />;
const box = {
  contentStyle: { borderRadius: 4, border: "1px solid var(--color-line)", color: "var(--color-ink)" },
  itemStyle: { color: "var(--color-ink)" },
  cursor: { fill: "var(--color-line)", opacity: 0.4 },
};
const tooltip = <Tooltip {...box} formatter={(value) => dollars(Number(value))} labelFormatter={(year) => taxYearName(Number(year))} />;
const legend = <Legend verticalAlign="top" align="left" height={32} itemSorter={null} formatter={(name) => <span className="text-ink">{name}</span>} />;
const line = { strokeWidth: 2, dot: false, legendType: "plainline", isAnimationActive: false } as const;
const bar = { isAnimationActive: false, radius: 3 } as const;

function Frame({ title, note, height = 260, children }: { title: string; note: string; height?: number; children: React.ReactElement }) {
  return (
    <figure className="min-w-0">
      <figcaption>
        <h3 className="text-lg font-semibold">{title}</h3>
        <p className="mb-3 text-slate">{note}</p>
      </figcaption>
      <ResponsiveContainer width="100%" height={height}>{children}</ResponsiveContainer>
    </figure>
  );
}

/** Cash in or out each year after tax. The year by year table holds the same figures. */
export function CashChart({ years, breakEven }: { years: TaxYear[]; breakEven: number | null }) {
  return (
    <Frame title="Cash in or out of your pocket, after tax"
      note={breakEven === null ? "Before tax, rent never covers the outgoings during the loan term." : `Before tax, rent first covers the outgoings in ${taxYearName(breakEven)}.`}>
      <BarChart data={years} accessibilityLayer>
        {grid}{xAxis}{yAxis}{tooltip}
        <ReferenceLine y={0} stroke="var(--color-ink)" />
        <Bar dataKey="after_tax_cents" name="Cash after tax" maxBarSize={22} {...bar}>
          {years.map((year) => <Cell key={year.tax_year} fill={year.after_tax_cents < 0 ? "var(--color-manor)" : "var(--color-cottage)"} />)}
        </Bar>
      </BarChart>
    </Frame>
  );
}

/** Value against loan, with low and high growth when they were asked for. */
export function EquityChart({ years }: { years: TaxYear[] }) {
  const last = years[years.length - 1];
  const ranged = last.value_low_cents !== undefined;
  return (
    <Frame title="What you own and what you owe" note={`${dollars(last.property_value_cents - last.loan_balance_cents)} of equity at the end of ${taxYearName(last.tax_year)}.`}>
      <LineChart data={years} accessibilityLayer>
        {grid}{xAxis}{yAxis}{tooltip}{legend}
        {ranged && <Line dataKey="value_high_cents" name="High growth" stroke="var(--color-series-1)" strokeDasharray="2 4" {...line} />}
        <Line dataKey="property_value_cents" name={ranged ? "Expected value" : "Property value"} stroke="var(--color-series-1)" {...line} />
        {ranged && <Line dataKey="value_low_cents" name="Low growth" stroke="var(--color-series-1)" strokeDasharray="7 4" {...line} />}
        <Line dataKey="loan_balance_cents" name="Owed at 30 June" stroke="var(--color-series-2)" {...line} />
      </LineChart>
    </Frame>
  );
}

/** Total interest against the gain in value. The loan is dashed ink, because orange beside green is hard to tell apart. */
export function InterestAgainstGrowth({ years, priceCents }: { years: TaxYear[]; priceCents: number }) {
  const data = years.map((y) => ({ tax_year: y.tax_year, interest: y.interest_so_far_cents, gain: y.property_value_cents - priceCents, loan: y.loan_balance_cents }));
  const passed = data.find((y) => y.gain > y.interest);
  return (
    <Frame title="Interest paid against the gain in value"
      note={passed ? `The gain first passes all the interest paid in ${taxYearName(passed.tax_year)}.` : "The gain never passes the interest paid during the loan term."}>
      <LineChart data={data} accessibilityLayer>
        {grid}{xAxis}{yAxis}{tooltip}{legend}
        <Line dataKey="gain" name="Gain in value" stroke="var(--color-series-1)" {...line} />
        <Line dataKey="interest" name="Interest so far" stroke="var(--color-series-6)" {...line} />
        <Line dataKey="loan" name="Owed at 30 June" stroke="var(--color-ink)" strokeDasharray="6 4" {...line} />
      </LineChart>
    </Frame>
  );
}

/** One year's costs from largest to smallest. */
export function CostBreakdown({ costs, name }: { costs: { label: string; cents: number }[]; name: string }) {
  const sorted = costs.filter((cost) => cost.cents > 0).sort((a, b) => b.cents - a.cents);
  const total = sorted.reduce((sum, cost) => sum + cost.cents, 0);
  if (!sorted.length) return <p>No costs in {name}.</p>;
  return (
    <Frame title={`Where the money goes in ${name}`} height={sorted.length * 34 + 16}
      note={`${sorted[0].label} is the largest, at ${percent(sorted[0].cents / total, 0)} of ${dollars(total)}.`}>
      <BarChart data={sorted} layout="vertical" margin={{ right: 72 }} accessibilityLayer>
        <XAxis type="number" hide />
        <YAxis type="category" dataKey="label" {...axis} width={150} interval={0} />
        <Tooltip {...box} formatter={(value) => dollars(Number(value))} />
        <Bar dataKey="cents" name="Cost" fill="var(--color-series-1)" maxBarSize={20} {...bar}>
          <LabelList dataKey="cents" position="right" formatter={(value) => dollars(Number(value))} fill="var(--color-ink)" fontSize={13} />
        </Bar>
      </BarChart>
    </Frame>
  );
}

/** Rent against everything paid out, month by month, with the net as a line. */
export function MonthsChart({ starts, rent, out, name }: { starts: string[]; rent: number[]; out: number[]; name: string }) {
  const data = starts.map((start, i) => ({ month: monthName(start).split(" ")[0], rent: rent[i], out: -out[i] }));
  const worst = data.reduce((low, row) => (row.rent - row.out < low.rent - low.out ? row : low), data[0]);
  return (
    <Frame title={`Month by month in ${name}`} note={`${worst.month} is the tightest month: ${dollars(worst.rent)} in and ${dollars(worst.out)} out.`}>
      <BarChart data={data} accessibilityLayer>
        {grid}
        <XAxis dataKey="month" {...axis} />
        {yAxis}
        <Tooltip {...box} formatter={(value) => dollars(Number(value))} />
        {legend}
        <Bar dataKey="rent" name="Rent" fill="var(--color-series-1)" maxBarSize={16} {...bar} />
        <Bar dataKey="out" name="Money out" fill="var(--color-series-2)" maxBarSize={16} {...bar} />
      </BarChart>
    </Frame>
  );
}

/** The loan as planned and as paid, with a marker at each rate change and lump sum. */
export function BalanceChart({ rows, planned, today }: { rows: MonthRow[]; planned: { date: string; cents: number }[]; today: string }) {
  const paid = new Map(rows.map((row) => [row.date, row]));
  const data = planned.map(({ date, cents }) => ({ date, planned: cents, paid: paid.get(date)?.closing_cents ?? 0 }));
  const rates = rows.filter((row, i) => i > 0 && row.annual_rate !== rows[i - 1].annual_rate);
  // Label a rate only when the last label is at least three years back, so labels can't overlap.
  const labelled = new Set<string>();
  let last = 0;
  for (const row of rates) {
    const year = Number(row.date.slice(0, 4));
    if (year - last >= 3) {
      labelled.add(row.date);
      last = year;
    }
  }
  const lumps = rows.filter((row) => row.lump_sum_cents !== 0);
  const now = data.findLast((row) => row.date <= today)?.date;
  return (
    <Frame title="The balance as planned and as paid" height={320}
      note={`${rates.length ? "Dotted lines mark rate changes. " : ""}${lumps.length ? "Dots mark lump sums and redraws. " : ""}Planned means required repayments only.`}>
      <LineChart data={data} margin={{ top: 20 }} accessibilityLayer>
        {grid}
        <XAxis dataKey="date" {...axis} minTickGap={48} tickFormatter={(date) => String(date).slice(0, 4)} />
        {yAxis}
        <Tooltip {...box} formatter={(value) => dollars(Number(value))} labelFormatter={(date) => monthName(String(date))} />
        {legend}
        {rates.map((row) => (
          <ReferenceLine key={row.date} x={row.date} stroke="var(--color-slate)" strokeDasharray="2 3"
            label={labelled.has(row.date) ? { value: percent(row.annual_rate), position: "insideTopLeft", fontSize: 12, fill: "var(--color-slate)", className: "max-sm:hidden" } : undefined} />
        ))}
        {now && <ReferenceLine x={now} stroke="var(--color-wattle)" strokeWidth={2} label={{ value: "Today", position: "insideTopRight", fontSize: 12, fill: "var(--color-ink)" }} />}
        <Line dataKey="planned" name="As planned" stroke="var(--color-slate)" strokeDasharray="6 4" {...line} />
        <Line dataKey="paid" name="As paid" stroke="var(--color-series-2)" {...line} />
        {lumps.slice(0, 60).map((row) => <ReferenceDot key={row.date} x={row.date} y={row.closing_cents} r={5} fill="var(--color-series-2)" stroke="white" strokeWidth={2} />)}
      </LineChart>
    </Frame>
  );
}

/** Interest and principal in each year's repayments. */
export function RepaymentChart({ years }: { years: TaxYear[] }) {
  const data = years.filter((y) => y.interest_cents || y.principal_cents);
  const first = data.find((y) => y.months === 12) ?? data[0];
  return (
    <Frame title="Where your repayments go" note={`Interest is ${percent(first.interest_cents / (first.interest_cents + first.principal_cents), 0)} of what you repay in ${taxYearName(first.tax_year)}.`}>
      <BarChart data={data} accessibilityLayer>
        {grid}{xAxis}{yAxis}{tooltip}{legend}
        <Bar dataKey="interest_cents" name="Interest" stackId="loan" fill="var(--color-series-6)" stroke="var(--color-surface)" maxBarSize={22} isAnimationActive={false} />
        <Bar dataKey="principal_cents" name="Principal" stackId="loan" fill="var(--color-series-7)" stroke="var(--color-surface)" maxBarSize={22} isAnimationActive={false} />
      </BarChart>
    </Frame>
  );
}

/** Profit or loss after tax for each year the property could be sold. Choosing a bar chooses that year. */
export function ProfitChart({ rows, chosen, onChoose }: { rows: TaxYear[]; chosen: number; onChoose: (taxYear: number) => void }) {
  const first = rows.find((row) => row.sale.profit_cents > 0);
  return (
    <Frame title="Profit by the year you sell"
      note={first ? `Selling first makes a profit in ${taxYearName(first.tax_year)}. Choose a bar to see that year.` : "Selling never makes a profit during the loan term."}>
      <BarChart data={rows} accessibilityLayer>
        {grid}{xAxis}{yAxis}
        <Tooltip {...box} formatter={(value) => dollars(Number(value))} labelFormatter={(year) => `Sold in ${taxYearName(Number(year))}`} />
        <ReferenceLine y={0} stroke="var(--color-ink)" />
        <Bar dataKey="sale.profit_cents" name="Profit" maxBarSize={22} {...bar}>
          {rows.map((row) => (
            <Cell key={row.tax_year} cursor="pointer" onClick={() => onChoose(row.tax_year)} stroke={row.tax_year === chosen ? "var(--color-ink)" : "none"} strokeWidth={2}
              fill={row.sale.profit_cents < 0 ? "var(--color-manor)" : "var(--color-cottage)"} />
          ))}
        </Bar>
      </BarChart>
    </Frame>
  );
}

/** Savings over time, with a dot at each payment. */
export function SavingsChart({ rows }: { rows: PlanRow[] }) {
  const data = rows.map((row, i) => ({ ...row, i }));
  return (
    <Frame title="Your savings and what is due" note="Dots mark payments. Below zero, the money isn't there yet.">
      <LineChart data={data} accessibilityLayer>
        {grid}
        <XAxis dataKey="i" {...axis} minTickGap={40} tickFormatter={(i) => (rows[Number(i)] ? monthName(rows[Number(i)].date) : "")} />
        {yAxis}
        <Tooltip {...box} formatter={(value) => dollars(Number(value))} labelFormatter={(i) => (rows[Number(i)] ? `${rows[Number(i)].label}, ${monthName(rows[Number(i)].date)}` : "")} />
        <ReferenceLine y={0} stroke="var(--color-ink)" />
        <Line dataKey="balance_cents" name="Savings" stroke="var(--color-series-1)" {...line} />
        {data.filter((row) => row.i > 0 && row.change_cents < 0).map((row) => <ReferenceDot key={row.i} x={row.i} y={row.balance_cents} r={5} fill="var(--color-series-2)" stroke="white" strokeWidth={2} />)}
      </LineChart>
    </Frame>
  );
}
