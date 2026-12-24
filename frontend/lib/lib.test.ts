// @featuretrace:property-analysis — checks for saving, pasting, exporting and the savings plan
// Layer: test
// Data flow: test cases -> lib/*
// Related: frontend/lib/scenarios.ts, frontend/lib/paste.ts, frontend/lib/export.ts, frontend/lib/savings.ts
import { describe, expect, it, vi } from "vitest";
import { fieldError, type Months, type Options } from "./api";
import { TAX_COLUMNS, totalOf, type Column } from "./columns";
import { addMonths, repaymentDate, taxYearOf } from "./dates";
import { startingInputs } from "./defaults";
import { toCsv } from "./export";
import { monthTable, rowsOf } from "./months";
import { parseCents, parseDate, parseDepreciation, parseNumber, parseStatement, parseTaxYear } from "./paste";
import { savingsPlan } from "./savings";
import { load, migrate, parse, save } from "./scenarios";

const options = { dwellings: [{ id: "apartment", annual_costs: { strata_cents: 400_000 } }] } as unknown as Options;
const defaults = startingInputs(options, "2026-12-24");
const scenario = { id: "a", name: "My unit", savedAt: "2026-12-24", version: 1 as const, inputs: defaults };

describe("scenarios", () => {
  it("survives a round trip and gives new fields their default", () => {
    expect(parse(JSON.stringify(scenario), defaults).inputs).toEqual(defaults);
    const old = structuredClone(scenario) as { inputs: { sale?: unknown; loans: { offset_cents?: number }[] } };
    delete old.inputs.sale;
    delete old.inputs.loans[0].offset_cents;
    expect(parse(JSON.stringify(old), defaults).inputs).toEqual(defaults);
  });
  it("keeps the user's own keys", () => {
    const own = structuredClone(scenario);
    own.inputs.cost_lines[0].actuals = { "2027": 5 };
    own.inputs.property.growth_by_year = { "2028": 0.1 };
    expect(parse(JSON.stringify(own), defaults).inputs).toEqual(own.inputs);
  });
  it("refuses what it can't read, and says why", () => {
    expect(() => parse("{", defaults)).toThrow("isn't a saved property");
    expect(() => parse(JSON.stringify({ ...scenario, version: 2 }), defaults)).toThrow("version 2");
    const odd = { ...scenario, inputs: { ...defaults, colour: "red" } };
    expect(() => parse(JSON.stringify(odd), defaults)).toThrow("colour");
    expect("colour" in migrate(odd, defaults).scenario.inputs).toBe(false); // storage drops it, so the API never sees it
  });
  it("works when storage is blocked or corrupt", () => {
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error(); }, setItem: () => { throw new Error(); } });
    expect(load(defaults)).toEqual([]);
    expect(save([scenario])).toBe(false);
    vi.stubGlobal("localStorage", { getItem: () => JSON.stringify([scenario, { broken: true }]) });
    expect(load(defaults)).toHaveLength(1);
    vi.unstubAllGlobals();
  });
});

describe("pasting", () => {
  it("reads amounts and dates", () => {
    expect([parseNumber("$500,000.50"), parseNumber("6.25%"), parseNumber("1.234"), parseNumber("0.0123", 4), parseNumber("x")]).toEqual([500000.5, 6.25, null, 0.0123, null]);
    expect([parseCents("(1,234.50)"), parseCents("19.99")]).toEqual([-123450, 1999]);
    expect([parseDate("4/7/2024"), parseDate("2024-07-04"), parseDate("4 Jul 24"), parseDate("31/02/2024")]).toEqual(["2024-07-04", "2024-07-04", "2024-07-04", null]);
    expect(["2024-25", "FY25", "1-Jul-24 to 30-Jun-25", "2024–2025", "2024-27", "soon"].map(parseTaxYear)).toEqual([2025, 2025, 2025, 2025, null, null]);
  });
  it("reads a surveyor's schedule", () => {
    const { rows, problems } = parseDepreciation("Year\tDiminishing\tPrime\n2024-25\t$7,000\t6,000\t5,000\nFY26\t6,500\t6,000\nFY26\t1\t1\nTotal\t9\t9");
    expect(rows).toEqual([
      { tax_year: 2025, diminishing_cents: 700_000, prime_cents: 600_000, building_cents: 500_000 },
      { tax_year: 2026, diminishing_cents: 650_000, prime_cents: 600_000, building_cents: null },
    ]);
    expect(problems).toHaveLength(2);
  });
  it("reads a statement with debit and credit, or one signed amount", () => {
    const two = parseStatement('Date,Description,Debit,Credit,Balance\n04/07/2024,"Interest, charged",2465.75,,"502,465.75"\n04/07/2024,Direct debit,,2997.76,"499,467.99"\n05/07/2024,Redraw,100,,\nbad,x,1,,');
    expect(two.rows.map((r) => [r.type, r.amount_cents, r.balance_cents])).toEqual([["interest", 246575, 50246575], ["repayment", 299776, 49946799], ["redraw", 10000, null]]);
    expect(two.problems).toHaveLength(1);
    const one = parseStatement("Transaction Date,Amount,Details\n2024-07-04,-2465.75,INTEREST\n2024-07-04,2997.76,PAYMENT\n2024-07-06,-2997.76,Payment dishonoured");
    expect(one.rows.map((r) => r.type)).toEqual(["interest", "repayment", "dishonour"]);
    expect(parseStatement("a,b\n1,2").problems[0]).toContain("headings");
  });
});

describe("dates and errors", () => {
  it("counts months like the engine", () => {
    expect([addMonths("2024-01-31", 1), addMonths("2024-12-15", 1), addMonths("2024-07-04", 0)]).toEqual(["2024-02-29", "2025-01-15", "2024-07-04"]);
    expect([repaymentDate("2024-07-04", "2025-06-10"), repaymentDate("2024-07-04", "2025-07-04"), repaymentDate("2024-07-04", "2020-01-01")]).toEqual(["2025-07-04", "2025-07-04", "2024-07-04"]);
    expect([taxYearOf("2027-06-30"), taxYearOf("2027-07-01")]).toEqual([2027, 2028]);
  });
  it("names the field that was refused", () => {
    const error = fieldError({ detail: [{ loc: ["body", "loans", 0], msg: "Value error, Two rate changes fall in July 2025" }] });
    expect([error.message, error.path]).toEqual(["Two rate changes fall in July 2025.", "loans.0"]);
    expect(fieldError(null).message).toContain("can't be used");
  });
});

const months: Months = {
  start: ["2024-06-04", "2024-07-04", "2024-08-04"], date: ["2024-07-04", "2024-08-04", "2024-09-04"], tax_year: [2024, 2025, 2025],
  rent_cents: [100, 100, 150], costs: { strata_cents: [0, 40, 0] }, annual_rate: [0.06, 0.06, 0.06], interest_cents: [10, 9, 0], principal_cents: [20, 21, 0],
  lump_sum_cents: [0, 5, 0], required_cents: [30, 30, 0], closing_cents: [26, 0, 0], scheduled_balance_cents: [26, 5, 0], value_cents: [1, 1, 1], actual_months: 1,
};

describe("months", () => {
  it("stops at the last repayment and rebuilds the opening balance", () => {
    const rows = rowsOf(months);
    expect(rows.map((r) => [r.opening_cents, r.closing_cents, r.days, r.actual])).toEqual([[46, 26, 30, true], [26, 0, 31, false]]);
  });
  it("adds to the same total by row and by column", () => {
    const { lines, net } = monthTable(months, 2025);
    expect(net.cents).toEqual([25, 150]);
    expect(lines.reduce((sum, l) => sum + l.total, 0)).toBe(net.total);
    expect(lines[0]).toMatchObject({ id: "rent", total: 250, average: 125 });
  });
});

describe("export", () => {
  it("keeps numbers as numbers and makes formulas safe", () => {
    const columns: Column<[string, number]>[] = [
      { id: "a", label: "Name", group: "Main", kind: "text", value: (r) => r[0], total: undefined },
      { id: "b", label: "Net, a year", group: "Main", kind: "cents", value: (r) => r[1], total: "sum" },
      { id: "c", label: "Year", group: "Main", kind: "year", value: () => 2027 },
    ];
    const rows: [string, number][] = [["=SUM(A1)", -12345], ['say "hi"', 5]];
    expect(toCsv(columns, rows)).toBe('\uFEFFName,"Net, a year",Year\r\n\'=SUM(A1),-123.45,2026–27\r\n"say ""hi""",0.05,2026–27\r\n');
    expect(columns.map((c) => totalOf(c, rows))).toEqual([null, -12340, null]);
  });
  it("shows eight columns at most to start", () => {
    expect(TAX_COLUMNS.filter((c) => c.group === "Main").length).toBeLessThanOrEqual(8);
  });
});

describe("savings plan", () => {
  it("finds the shortfall and the saving that closes it", () => {
    const due = [{ date: "2027-12-24", amount_cents: 5_000_000, label: "Settlement" }, { date: "2027-01-10", amount_cents: 500_000, label: "Exchange" }];
    const plan = savingsPlan("2026-12-24", 1_000_000, 100_000, 0.04, due);
    expect(plan.short_on).toBe("2027-12-24");
    const enough = savingsPlan("2026-12-24", 1_000_000, plan.monthly_needed_cents!, 0.04, due);
    expect(enough.shortfall_cents).toBe(0);
    expect(savingsPlan("2026-12-24", 1_000_000, plan.monthly_needed_cents! - 200, 0.04, due).shortfall_cents).toBeGreaterThan(0);
  });
  it("says when saving can't help", () => {
    expect(savingsPlan("2026-12-24", 0, 100, 0, [{ date: "2026-12-30", amount_cents: 1, label: "Now" }]).monthly_needed_cents).toBeNull();
  });
});
