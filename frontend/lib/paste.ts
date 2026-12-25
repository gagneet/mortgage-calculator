// @featuretrace:property-analysis — read amounts, dates and tables pasted from a spreadsheet or bank
// Layer: frontend
// Data flow: pasted text or CSV -> parseStatement(), parseDepreciation() -> preview
// Related: frontend/components/views/TrackView.tsx, frontend/components/TaxInputs.tsx
import type { Bill, DepreciationYear, RowType, StatementRow } from "./api";

/** A typed number without its dollar sign, separators or percent sign. Null when it isn't one. */
export function parseNumber(text: string, decimals = 2): number | null {
  const clean = text.replace(/[$,%\s]/g, "").replace(/^−/, "-");
  return new RegExp(`^-?(\\d+\\.?\\d{0,${decimals}}|\\.\\d{1,${decimals}})$`).test(clean) ? Number(clean) : null;
}

/** Dollars as text to whole cents. Brackets mean negative, as in accounts. */
export function parseCents(text: string): number | null {
  const trimmed = text.trim();
  const bracketed = /^\((.*)\)$/.exec(trimmed);
  const number = parseNumber(bracketed ? bracketed[1] : trimmed);
  return number === null ? null : Math.round(number * 100) * (bracketed ? -1 : 1);
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** 25/12/2026, 2026-12-25 or 25 Dec 2026 as an ISO date. Null when it isn't a real day. */
export function parseDate(text: string): string | null {
  const clean = text.trim();
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(clean);
  const local = /^(\d{1,2})[/\-. ]([A-Za-z]{3,9}|\d{1,2})[/\-. ](\d{2}|\d{4})$/.exec(clean);
  let year: number, month: number, day: number;
  if (iso) [year, month, day] = iso.slice(1).map(Number);
  else if (local) {
    day = Number(local[1]);
    month = /\d/.test(local[2]) ? Number(local[2]) : MONTHS.indexOf(local[2].slice(0, 3).toLowerCase()) + 1;
    year = Number(local[3]) + (local[3].length === 2 ? 2000 : 0);
  } else return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  return month >= 1 && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date.toISOString().slice(0, 10) : null;
}

/** Rows and cells from pasted or CSV text, with quoted cells. Tabs win when there are any. */
export function cells(text: string): string[][] {
  const separator = text.includes("\t") ? "\t" : ",";
  const rows: string[][] = [[]];
  let cell = "";
  let quoted = false;
  const source = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') cell += source[++i];
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"' && cell === "") quoted = true;
    else if (char === separator || char === "\n") {
      rows[rows.length - 1].push(cell.trim());
      cell = "";
      if (char === "\n") rows.push([]);
    } else cell += char;
  }
  rows[rows.length - 1].push(cell.trim());
  return rows.filter((row) => row.some(Boolean));
}

/** The year a tax year ends in, from 2024-25, FY25 or "1-Jul-24 to 30-Jun-25". */
export function parseTaxYear(text: string): number | null {
  const full = (digits: string) => Number(digits) + (digits.length === 2 ? 2000 : 0);
  const clean = text.trim();
  const pair = /^(\d{4})\s*[-–/]\s*(\d{2}|\d{4})$/.exec(clean);
  if (pair) return full(pair[2]) % 100 === (Number(pair[1]) + 1) % 100 ? Number(pair[1]) + 1 : null;
  const short = /^FY\s*'?(\d{4}|\d{2})$/i.exec(clean);
  if (short) return full(short[1]);
  const range = /(?:to|-|–)\s*30[\s/-]*(?:jun[e]?|0?6)[\s/-]*(\d{4}|\d{2})$/i.exec(clean);
  if (range) return full(range[1]);
  return /^(19|20)\d{2}$/.test(clean) ? Number(clean) : null;
}

/** What could be read, and the lines that couldn't. */
export interface Parsed<Row> {
  rows: Row[];
  problems: string[];
  /** Lines that were read but aren't rows, and anything the user should check. */
  notes?: string[];
}

/** A surveyor's schedule: year, diminishing value, prime cost and, if there is one, the building part. */
export function parseDepreciation(text: string): Parsed<DepreciationYear> {
  const rows: DepreciationYear[] = [];
  const problems: string[] = [];
  for (const [index, row] of cells(text).entries()) {
    const year = parseTaxYear(row[0]);
    // Cells keep their places: an empty prime cost mustn't make the building part the prime cost.
    const [diminishing, prime, building] = row.slice(1, 4).map((cell) => (cell ? parseCents(cell) : undefined));
    if (year === null || diminishing == null || [diminishing, prime, building].some((a) => a === null || (a ?? 0) < 0)) {
      if (index > 0 || year !== null) problems.push(row.join(" ")); // the first line may be headings
      continue;
    }
    if (rows.some((r) => r.tax_year === year)) {
      problems.push(`${row[0]} is there twice`);
      continue;
    }
    rows.push({ tax_year: year, diminishing_cents: diminishing, prime_cents: prime ?? diminishing, building_cents: building ?? null });
  }
  return { rows: rows.sort((a, b) => a.tax_year - b.tax_year), problems };
}

/** Bills, one a line: the date, the amount and a note. "One-off" or "special" in the note marks it as one. */
export function parseBills(text: string): Parsed<Bill> {
  const rows: Bill[] = [];
  const problems: string[] = [];
  for (const [index, row] of cells(text).entries()) {
    const date = parseDate(row[0]);
    const cents = parseCents(row[1] ?? "");
    if (!date || cents === null || cents < 0) {
      if (index > 0 || date) problems.push(row.join(" ")); // the first line may be headings
      continue;
    }
    const note = row.slice(2).filter(Boolean).join(" ").slice(0, 80);
    rows.push({ date, amount_cents: cents, note, one_off: /one.?off|special/i.test(note) });
  }
  return { rows: rows.sort((a, b) => a.date.localeCompare(b.date)), problems };
}

const KINDS: [RegExp, RowType][] = [
  [/dishono|reversal|returned|unpaid/i, "dishonour"],
  [/interest/i, "interest"],
  [/redraw|withdraw/i, "redraw"],
  [/fee|charge/i, "fee"],
  [/extra|additional|lump/i, "extra"],
];

/** Guess what a statement line is from its words, then from whether it raises the balance. */
export function rowType(words: string, addsToBalance: boolean): RowType {
  const found = KINDS.find(([pattern]) => pattern.test(words))?.[1];
  const adds = found === "interest" || found === "fee" || found === "redraw" || found === "dishonour";
  // "Interest saved" on a credit, say, isn't an interest charge, so the direction has to agree.
  if (found && adds === addsToBalance) return found;
  return addsToBalance ? "redraw" : "repayment";
}

/** A bank's CSV. Columns are found by their headings: date, description, debit and credit or one amount, balance. */
export function parseStatement(text: string): Parsed<StatementRow> {
  const [head = [], ...lines] = cells(text);
  const find = (pattern: RegExp) => head.findIndex((title) => pattern.test(title));
  // A description says more than a type column ("DEBIT"), so it wins when a statement has both.
  const described = find(/desc|detail|narrat/i);
  const at = {
    date: find(/date/i), words: described >= 0 ? described : find(/transaction(?! date)|type|what/i),
    debit: find(/debit|\bout\b/i), credit: find(/credit|\bin\b/i), amount: find(/amount|value/i), balance: find(/balance/i),
  };
  if (at.date < 0 || (at.amount < 0 && at.debit < 0 && at.credit < 0)) {
    return { rows: [], problems: ["The first line needs headings: a date, and either an amount or debit and credit columns."] };
  }
  const rows: StatementRow[] = [];
  const problems: string[] = [];
  const notes: string[] = [];
  const days = lines.map((line) => parseDate(line[at.date] ?? "")).filter((day) => day !== null);
  if (days.length > 1 && days[0] > days[days.length - 1]) lines.reverse(); // newest first
  for (const line of lines) {
    const words = at.words < 0 ? "" : (line[at.words] ?? "");
    // The bank lists a new rate as a line of text. The day in the text is the one that counts.
    const told = /interest rate on (\S+) to ([\d.]+)%/i.exec(words);
    const from = told && parseDate(told[1]);
    if (told && from) {
      rows.push({ date: from, type: "rate_change", amount_cents: 0, rate: Math.round(Number(told[2]) * 1e4) / 1e6, balance_cents: null });
      continue;
    }
    const date = parseDate(line[at.date] ?? "");
    const cents = (column: number) => (column < 0 || !line[column] ? 0 : parseCents(line[column].replace(/\s*(DR|CR)$/i, "")));
    const [debit, credit, amount] = [cents(at.debit), cents(at.credit), cents(at.amount)];
    if (!date || debit === null || credit === null || amount === null) {
      problems.push(line.join(" "));
      continue;
    }
    // On a loan account money out (a debit, a negative amount, or one marked DR) raises what is owed.
    const marked = /DR$/i.test(line[at.amount] ?? "");
    const change = at.debit >= 0 || at.credit >= 0 ? Math.abs(debit) - Math.abs(credit) : marked ? Math.abs(amount) : -amount;
    if (!change) {
      notes.push(`${line[at.date]} ${words || "No amount"}`);
      continue;
    }
    const balance = cents(at.balance);
    rows.push({
      date, type: rowType(words, change > 0), amount_cents: Math.abs(change), rate: null,
      balance_cents: at.balance < 0 || balance === null || !line[at.balance] ? null : Math.abs(balance),
    });
  }
  if (at.balance >= 0 && rows.length > 0 && rows.every((row) => !row.balance_cents)) {
    for (const row of rows) row.balance_cents = null;
    notes.unshift("This file has no balances, so check the last one yourself.");
  }
  const first = (row: StatementRow) => (row.type === "interest" ? 0 : row.type === "repayment" ? 1 : 2);
  return { rows: rows.sort((a, b) => a.date.localeCompare(b.date) || first(a) - first(b)), problems, notes };
}
