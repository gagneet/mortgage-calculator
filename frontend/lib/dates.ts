// @featuretrace:property-analysis — ISO dates without time zones
// Layer: frontend
// Data flow: ISO date -> addMonths(), repaymentMonth() -> inputs and tables
// Related: frontend/lib/defaults.ts, frontend/components/LoanInputs.tsx
const iso = (year: number, month: number, day: number) =>
  `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

/** Today where the user is, as an ISO date. */
export function today(): string {
  const now = new Date();
  return iso(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/** The same day some months later, or that month's last day when it is shorter. */
export function addMonths(date: string, months: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const at = year * 12 + month - 1 + months;
  const y = Math.floor(at / 12);
  const m = (at % 12) + 1;
  return iso(y, m, Math.min(day, new Date(Date.UTC(y, m, 0)).getUTCDate()));
}

/** The day some days earlier, moved back to the 28th so that every month has it. */
export function daysBefore(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const at = new Date(Date.UTC(year, month - 1, day - days));
  return iso(at.getUTCFullYear(), at.getUTCMonth() + 1, Math.min(28, at.getUTCDate()));
}

/** Whole days between two ISO dates. */
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/** The first repayment on or after a day, which is when a dated change takes effect with monthly interest. */
export function repaymentDate(firstRepayment: string, day: string): string {
  const [y, m] = firstRepayment.split("-").map(Number);
  const [year, month] = day.split("-").map(Number);
  const months = Math.max(0, year * 12 + month - (y * 12 + m));
  const due = addMonths(firstRepayment, months);
  return due < day ? addMonths(firstRepayment, months + 1) : due;
}

/** The four quarters of the tax year that ends in `year`, with the days in each. */
export const quarters = (year: number) =>
  [[`${year - 1}-07-01`, `${year - 1}-10-01`], [`${year - 1}-10-01`, `${year}-01-01`], [`${year}-01-01`, `${year}-04-01`], [`${year}-04-01`, `${year}-07-01`]]
    .map(([from, to], i) => ({ label: ["July to September", "October to December", "January to March", "April to June"][i], days: daysBetween(from, to) }));

/** A year's charge for one quarter, or a quarter's for a year. Revenue offices divide by 365. */
export const quarterCents = (yearlyCents: number, days: number) => Math.round((yearlyCents * days) / 365);
/** The yearly charge behind one quarterly notice. */
export const yearFromQuarter = (quarterlyCents: number, days: number) => Math.round((quarterlyCents * 365) / days);

/** The calendar year a day's tax year ends in. */
export const taxYearOf = (date: string) => Number(date.slice(0, 4)) + (Number(date.slice(5, 7)) >= 7 ? 1 : 0);
