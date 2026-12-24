// @featuretrace:property-analysis — the only place that turns cents into dollars
// Layer: frontend
// Data flow: API cents -> dollars(), dollarsAndCents() -> page
// Related: frontend/components/ReportTable.tsx, frontend/components/RentLedger.tsx
// The API speaks integer cents. Dollars exist only here and in the text boxes.
const whole = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", maximumFractionDigits: 0 });
const exact = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" });
const compact = new Intl.NumberFormat("en-AU", {
  style: "currency",
  currency: "AUD",
  notation: "compact",
  maximumFractionDigits: 1,
});

/** Cents as whole dollars, for headline and table amounts. Never shows a negative zero. */
export const dollars = (cents: number) => whole.format(Math.round(cents / 100) || 0);
/** Cents as exact dollars, for repayments. */
export const dollarsAndCents = (cents: number) => exact.format(cents / 100);
/** Cents as a short amount such as $1.2M, for chart axes. */
export const shortDollars = (cents: number) => compact.format(cents / 100);
/** A decimal rate as a percentage: 0.065 gives 6.50%. */
export const percent = (rate: number, digits = 2) => `${(rate * 100).toFixed(digits)}%`;

/** A number of months in words: 14 gives "1 year 2 months". */
export function duration(months: number): string {
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const parts = [];
  if (years) parts.push(`${years} ${years === 1 ? "year" : "years"}`);
  if (rest || !years) parts.push(`${rest} ${rest === 1 ? "month" : "months"}`);
  return parts.join(" ");
}

/** A tax year from the calendar year it ends in: 2027 gives 2026–27. */
export const taxYearName = (endsIn: number) => `${endsIn - 1}–${String(endsIn).slice(-2)}`;

/** An ISO date as month and year, read as a local date so it never slips a day. */
export const monthName = (isoDate: string) =>
  new Date(`${isoDate}T00:00:00`).toLocaleDateString("en-AU", { month: "short", year: "numeric" });
