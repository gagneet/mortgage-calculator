// The API speaks integer cents. Dollars exist only here and in the text boxes.
const whole = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", maximumFractionDigits: 0 });
const exact = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" });
const compact = new Intl.NumberFormat("en-AU", {
  style: "currency",
  currency: "AUD",
  notation: "compact",
  maximumFractionDigits: 1,
});

export const dollars = (cents: number) => whole.format(Math.round(cents / 100) || 0);
export const dollarsAndCents = (cents: number) => exact.format(cents / 100);
export const shortDollars = (cents: number) => compact.format(cents / 100);
export const percent = (rate: number, digits = 2) => `${(rate * 100).toFixed(digits)}%`;

export function duration(months: number): string {
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const parts = [];
  if (years) parts.push(`${years} ${years === 1 ? "year" : "years"}`);
  if (rest || !years) parts.push(`${rest} ${rest === 1 ? "month" : "months"}`);
  return parts.join(" ");
}

export const monthName = (isoDate: string) =>
  new Date(`${isoDate}T00:00:00`).toLocaleDateString("en-AU", { month: "short", year: "numeric" });
