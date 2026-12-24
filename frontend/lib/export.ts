// @featuretrace:property-analysis — reports as CSV files
// Layer: frontend
// Data flow: Column[], rows -> toCsv() -> download()
// Related: frontend/lib/columns.ts, frontend/components/ReportTable.tsx
import type { Column } from "./columns";
import { taxYearName } from "./format";

const quote = (text: string) => (/[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text);

/** Text that a spreadsheet would run as a formula gets an apostrophe. Never use it on a number. */
const safe = (text: string) => (/^[=+\-@\t\r]/.test(text) ? `'${text}` : text);

function cell(kind: Column<never>["kind"], value: number | string | null): string {
  if (value === null) return "";
  if (typeof value === "string") return quote(safe(value));
  if (kind === "cents" || kind === "centsExact") return (value / 100).toFixed(2);
  if (kind === "year") return taxYearName(value);
  return String(kind === "rate" ? Math.round(value * 1e6) / 1e6 : value);
}

/** Every column, shown or not: dollars with cents, ISO dates and decimal rates. */
export function toCsv<Row>(columns: Column<Row>[], rows: Row[]): string {
  const lines = [columns.map((c) => quote(safe(c.label))), ...rows.map((row) => columns.map((c) => cell(c.kind, c.value(row))))];
  return "\uFEFF" + lines.map((line) => line.join(",")).join("\r\n") + "\r\n"; // the mark tells Excel it is UTF-8
}

/** Save a file from the browser. */
export function download(name: string, content: Blob | string, type = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(typeof content === "string" ? new Blob([content], { type }) : content);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
