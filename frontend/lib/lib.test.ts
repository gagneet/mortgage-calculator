// @featuretrace:property-analysis — checks for saving, pasting, exporting and the savings plan
// Layer: test
// Data flow: test cases -> lib/*
// Related: frontend/lib/scenarios.ts, frontend/lib/paste.ts, frontend/lib/export.ts, frontend/lib/savings.ts
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { looksOneOff, plannedCents } from "./actuals";
import { fieldError, requestBody, type Months, type Options } from "./api";
import { TAX_COLUMNS, totalOf, type Column } from "./columns";
import { addMonths, quarterCents, quarters, repaymentDate, taxYearOf, yearFromQuarter } from "./dates";
import { newInputs, startingInputs } from "./defaults";
import { againstNow, NO_TRIAL, withTrial } from "./whatif";
import { toCsv } from "./export";
import { monthTable, rowsOf } from "./months";
import { parseBills, parseCents, parseDate, parseDepreciation, parseNumber, parseStatement, parseTaxYear } from "./paste";
import { asBuyer, asOwner, depositOf, isDetailed, owningOf, withPrice } from "./quick";
import { savingsPlan } from "./savings";
import { clearAll, load, migrate, parse, parseFile, restoreAll, save } from "./scenarios";
import { balanceDue, buyingCosts, newSettlement } from "./settlement";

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
  it("reads a backup of several properties, or none of it", () => {
    expect(parseFile(JSON.stringify([scenario, { ...scenario, name: "Second" }]), defaults).map((each) => each.name)).toEqual(["My unit", "Second"]);
    expect(parseFile(JSON.stringify(scenario), defaults)).toHaveLength(1);
    expect(() => parseFile(JSON.stringify([scenario, { broken: true }]), defaults)).toThrow();
    expect(() => parseFile("[]", defaults)).toThrow();
  });
  it("clears only this page's own storage, and can put it back", () => {
    const box: Record<string, string> = { "property-calculator.v1": "[1]", "property-calculator.offers": "{}", other: "x" };
    const methods = { getItem: (key: string) => box[key] ?? null, setItem: (key: string, text: string) => { box[key] = text; }, removeItem: (key: string) => { delete box[key]; } };
    Object.defineProperties(box, Object.fromEntries(Object.entries(methods).map(([name, value]) => [name, { value, enumerable: false }])));
    vi.stubGlobal("localStorage", box);
    const kept = clearAll();
    expect(box).toEqual({ other: "x" });
    restoreAll(kept);
    expect(Object.keys(box).sort()).toEqual(["other", "property-calculator.offers", "property-calculator.v1"]);
    vi.unstubAllGlobals();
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
    const text = JSON.stringify([scenario, { broken: true }]);
    const kept: Record<string, string> = {};
    vi.stubGlobal("localStorage", { getItem: () => text, setItem: (key: string, value: string) => { kept[key] = value; } });
    expect(load(defaults)).toHaveLength(1);
    expect(kept).toEqual({ "property-calculator.v1.unreadable": text }); // the next save can't lose the broken one
    vi.unstubAllGlobals();
  });
});

describe("settlement", () => {
  const statement = {
    ...newSettlement(60_000_000), deposits: [{ date: "2024-01-10", amount_cents: 1_000_000 }, { date: "2024-03-10", amount_cents: 2_000_000 }],
    rates_cents: 70_000, water_cents: -10_000, strata_cents: 30_000, certificate_cents: 20_000, platform_cents: 10_000, changes_cents: 1_000_000, allowance_cents: 1_500_000,
  };
  it("adds up, and fills each cost once", () => {
    expect(balanceDue(statement)).toBe(56_620_000);
    expect(buyingCosts(statement)).toEqual({ searches_cents: 30_000, adjustments_cents: 90_000, building_work_cents: 1_000_000, rebate_cents: 1_500_000 });
    const real = JSON.parse(readFileSync("../backend/tests/fixtures/real_life.json", "utf8")).settlement;
    expect(balanceDue(real)).toBe(real.balance_due_cents);
  });
  it("is saved with the property and never sent", () => {
    const own = { ...scenario, inputs: { ...defaults, settlement: statement } };
    expect(parse(JSON.stringify(own), defaults).inputs.settlement).toEqual(statement);
    const sent = JSON.parse(requestBody(own.inputs));
    expect("settlement" in sent).toBe(false);
    expect(sent.purchase.settlement_date).toBe(defaults.purchase.settlement_date);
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
    // An empty prime cost keeps the building part in its own column.
    expect(parseDepreciation("FY27\t5,000\t\t4,000").rows).toEqual([{ tax_year: 2027, diminishing_cents: 500_000, prime_cents: 500_000, building_cents: 400_000 }]);
  });
  it("reads DR as owed more, and the description before the type", () => {
    const { rows } = parseStatement("Date,Transaction Type,Description,Amount,Balance\n01/07/2026,DEBIT,Interest charged,1500.00 DR,401500.00 DR\n02/07/2026,CREDIT,Repayment,2000.00 CR,399500.00 DR");
    expect(rows.map((row) => [row.type, row.amount_cents, row.balance_cents])).toEqual([["interest", 150_000, 40_150_000], ["repayment", 200_000, 39_950_000]]);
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

const real = JSON.parse(readFileSync(new URL("../../backend/tests/fixtures/real_life.json", import.meta.url), "utf8"));

describe("bills", () => {
  it("reads a date, an amount and a note", () => {
    const { rows, problems } = parseBills("Due\tAmount\tNote\n20/10/2025\t400\tLevy\n16/07/2025\t$1,600\tSpecial levy\nsoon\t5");
    expect(rows).toEqual([
      { date: "2025-07-16", amount_cents: 160_000, note: "Special levy", one_off: true },
      { date: "2025-10-20", amount_cents: 40_000, note: "Levy", one_off: false },
    ]);
    expect(problems).toEqual(["soon 5"]);
  });
});

describe("the bank's own file", () => {
  const file = (...lines: string[]) => parseStatement(['"Transaction Date","Description","Amount","Balance"', ...lines].join("\n"));
  it("reads rates in the text, drops balances that are all zero, and puts interest first", () => {
    const { rows, notes, problems } = file('"05/07/2026","Repayment/payment","3200","0"', '"05/07/2026","Interest Charged","-2500","0"',
      '"20/06/2026","We Confirm Changes to Your New Minimum Required Repayment Amount","0","0"',
      '"15/06/2026","Change in Interest Rate on 13/06/26 to 6.250% Per Annum","0","0"');
    expect(rows).toEqual([
      { date: "2026-06-13", type: "rate_change", amount_cents: 0, rate: 0.0625, balance_cents: null },
      { date: "2026-07-05", type: "interest", amount_cents: 250_000, rate: null, balance_cents: null },
      { date: "2026-07-05", type: "repayment", amount_cents: 320_000, rate: null, balance_cents: null },
    ]);
    expect(problems).toEqual([]);
    expect(notes).toEqual(["This file has no balances, so check the last one yourself.", "20/06/2026 We Confirm Changes to Your New Minimum Required Repayment Amount"]);
  });
  it("keeps real balances, even a last one of $0", () => {
    const { rows, notes } = file('"05/07/2026","Repayment/payment","3200","0"', '"05/06/2026","Repayment/payment","3200","3200"');
    expect(rows.map((r) => r.balance_cents)).toEqual([320_000, 0]);
    expect(notes).toEqual([]);
  });
  it("reads a whole made-up file, newest first", () => {
    const rows = real.request.loan.statement.rows.map((r: object) => ({ rate: null, balance_cents: null, ...r }));
    expect(parseStatement(real.csv).rows).toEqual(rows);
  });
});

describe("real amounts", () => {
  it("spots an amount far over the plan", () => {
    const planned = plannedCents(defaults, "strata", 2027);
    expect(planned).toBe(400_000);
    expect([looksOneOff(620_000, planned), looksOneOff(590_000, planned), looksOneOff(5, 0)]).toEqual([true, false, false]);
    expect(plannedCents(defaults, "rent", 2027)).toBe(55_000 * 50);
  });
});

describe("dates and errors", () => {
  it("counts months like the engine", () => {
    expect([addMonths("2024-01-31", 1), addMonths("2024-12-15", 1), addMonths("2024-07-04", 0)]).toEqual(["2024-02-29", "2025-01-15", "2024-07-04"]);
    expect([repaymentDate("2024-07-04", "2025-06-10"), repaymentDate("2024-07-04", "2025-07-04"), repaymentDate("2024-07-04", "2020-01-01")]).toEqual(["2025-07-04", "2025-07-04", "2024-07-04"]);
    expect([taxYearOf("2027-06-30"), taxYearOf("2027-07-01")]).toEqual([2027, 2028]);
  });
  it("splits a year's land tax into quarters", () => {
    expect(quarters(2027).map((q) => q.days)).toEqual([92, 92, 90, 91]);
    expect(quarters(2028)[2].days).toBe(91);
    expect([quarterCents(238_700, 92), yearFromQuarter(60_165, 92)]).toEqual([60_165, 238_698]);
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

describe("what if", () => {
  it("adds a trial to a copy and leaves the saved property alone", () => {
    const before = JSON.stringify(defaults);
    const tried = withTrial(defaults, { rates: [{ date: "2028-01-01", rate: 0.06 }], pay_cents: 400_000, once_cents: 1_000_000 }, "2027-06-01");
    expect(tried.loans[0].rate_changes).toEqual([{ date: "2028-01-01", rate: 0.06 }]);
    expect(tried.loans[0].pay_changes).toEqual([{ date: "2027-06-01", amount_cents: 400_000 }]);
    expect(tried.loans[0].lump_sums).toEqual([{ date: "2027-06-01", amount_cents: 1_000_000 }]);
    expect(JSON.stringify(defaults)).toBe(before);
    expect(withTrial(defaults, NO_TRIAL, "2027-06-01")).toEqual(defaults);
  });

  it("replaces a rate already entered for the same loan month, and turns a monthly average into fortnightly halves", () => {
    const loan = { ...defaults.loans[0], start_date: "2027-01-04", rate_changes: [{ date: "2027-06-10", rate: 0.07 }, { date: "2027-08-10", rate: 0.08 }] };
    const trial = { rates: [{ date: "2027-06-20", rate: 0.06 }], pay_cents: 325_000, once_cents: 0 };
    expect(withTrial({ ...defaults, loans: [loan] }, trial, "2027-06-20").loans[0].rate_changes).toEqual([loan.rate_changes[1], trial.rates[0]]);
    const often = withTrial({ ...defaults, loans: [{ ...loan, frequency: "fortnightly" }] }, trial, "2027-06-20").loans[0];
    expect(often.rate_changes).toHaveLength(3); // daily interest can hold both
    expect(often.pay_changes[0].amount_cents).toBe(300_000);
  });

  it("measures finish dates against today's payment, whatever is being tried", () => {
    const row = { years: 10, date: "2036-12-04", monthly_cents: 600_000, extra_cents: 100_000, interest_cents: 20_000_000, interest_saved_cents: 5_000_000 };
    expect(againstNow([row], 400_000, 50_000_000)).toEqual([{ ...row, extra_cents: 200_000, interest_saved_cents: 30_000_000 }]);
  });

  it("starts a new property on a tax rate and keeps a saved one on its income", () => {
    expect(newInputs(options).tax.tax_rate).toBe(0.32);
    expect(defaults.tax.tax_rate).toBeNull();
  });
});

describe("the sentence", () => {
  const answers = { bought: "2022-03-15", owed_cents: 52_000_000, rate: 0.066, pay_cents: 400_000 };

  it("keeps the deposit when the price changes", () => {
    const deposit = depositOf(defaults);
    expect(depositOf(withPrice(defaults, 80_000_000, deposit))).toBe(deposit);
    expect(withPrice(defaults, 5_000_000, 6_000_000).loans[0].amount_cents).toBe(0);
  });

  it("turns an owner's four answers into a loan and reads them back", () => {
    for (const day of ["2026-12-24", "2027-01-14", "2027-03-31", "2028-02-29"]) {
      const owned = asOwner(defaults, answers, day);
      expect(owningOf(owned, day, 1)).toEqual(answers);
      expect(owningOf(owned, "2030-01-01", 40_000_000).owed_cents).toBe(40_000_000); // paid down since
      expect(owned.loans[0].statement).toEqual({ opened: day, opening_cents: 52_000_000, rows: [] });
      expect(owned.loans[0].start_date > answers.bought).toBe(true);
      expect(owned.loans[0].amount_cents).toBeGreaterThan(52_000_000);
      expect(isDetailed(owned, true)).toBe(false);
    }
  });

  it("only reads back a property with more than the sentence holds, so nothing is lost", () => {
    const owned = asOwner(defaults, answers, "2026-12-24");
    const more = [{ offset_cents: 1 }, { interest_only_months: 60 }, { minimums: [{ date: "2027-01-01", amount_cents: 1 }] }, { term_months: 300 }, { extra_monthly_cents: 1 },
      { frequency: "weekly" as const }, { lmi_cents: 1 }, { repayment_mode: "reset" as const }];
    for (const change of more) expect(isDetailed({ ...owned, loans: [{ ...owned.loans[0], ...change }] }, true), JSON.stringify(change)).toBe(true);
    expect(isDetailed({ ...owned, purchase: { ...owned.purchase, contract_date: "2020-01-01" } }, true)).toBe(true);
    expect(isDetailed(defaults, false)).toBe(false);
    expect(isDetailed(defaults, true)).toBe(true); // an older saved loan, entered as what was first borrowed
  });

  it("manages a property bought last week or long ago, and goes back to buying", () => {
    expect(asOwner(defaults, { ...answers, bought: "2026-12-20" }, "2026-12-24").loans[0].statement).toBeNull();
    // A loan older than 29 years gets a longer term, so its first repayment still follows the purchase within a month.
    const old = asOwner(defaults, { ...answers, bought: "1985-01-01" }, "2026-12-24");
    expect([old.loans[0].start_date, old.loans[0].term_months]).toEqual(["1985-01-10", 516]);
    expect(isDetailed(old, true)).toBe(false);
    expect(owningOf(old, "2026-12-24", 1)).toEqual({ ...answers, bought: "1985-01-01" });
    const back = asBuyer(asOwner(defaults, answers, "2026-12-24"), "2026-12-24");
    expect(back.loans[0].statement).toBeNull();
    expect(depositOf(back)).toBe(defaults.property.price_cents * 0.2);
  });
});
