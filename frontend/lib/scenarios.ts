// @featuretrace:property-analysis — save, open and share properties in this browser
// Layer: frontend
// Data flow: page -> save() -> localStorage; file -> parse() -> page
// Related: frontend/app/page.tsx, frontend/components/ScenarioBar.tsx
import type { AnalysisRequest } from "./api";

/** One saved property. */
export interface Scenario {
  id: string;
  name: string;
  savedAt: string;
  version: 1;
  inputs: AnalysisRequest;
}

const PREFIX = "property-calculator.";
/** Where the saved properties are kept. */
export const KEY = `${PREFIX}v1`;
const MAX_FILE = 5_000_000;

/** Read a stored value. Gives the fallback when storage is empty, blocked or corrupt. */
export function stored<T>(key: string, fallback: T): T {
  try {
    const text = localStorage.getItem(key);
    return text === null ? fallback : (JSON.parse(text) as T);
  } catch {
    return fallback;
  }
}

/** Store a value. False when storage is blocked or full. */
export function store(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

// These hold whatever keys the user has added, so their keys aren't checked against the defaults.
const OPEN = new Set(["actuals", "growth_by_year", "bank_interest", "management_actuals"]);

/** Fit saved values to today's fields: missing ones get the default, and `unknown` collects the rest. */
function fit(saved: unknown, base: unknown, path: string, unknown: string[]): unknown {
  if (!isRecord(base) || OPEN.has(path.split(".").pop()!)) return saved === undefined ? base : saved;
  if (!isRecord(saved)) return base;
  for (const key of Object.keys(saved)) if (!(key in base)) unknown.push(path ? `${path}.${key}` : key);
  return Object.fromEntries(Object.entries(base).map(([key, value]) => [key, fit(saved[key], value, path ? `${path}.${key}` : key, unknown)]));
}

/** Bring a saved property up to today's fields. Add one step here for each new version. */
export function migrate(raw: unknown, defaults: AnalysisRequest): { scenario: Scenario; unknown: string[] } {
  if (!isRecord(raw) || !isRecord(raw.inputs)) throw new Error("This file isn't a saved property.");
  if (raw.version !== 1) throw new Error(`This file is version ${String(raw.version)}, and this page reads version 1. Nothing was changed.`);
  const unknown: string[] = [];
  const inputs = fit(raw.inputs, { ...defaults, loans: [], cost_lines: [] }, "", unknown) as AnalysisRequest;
  const loans = Array.isArray(inputs.loans) ? inputs.loans : [];
  inputs.loans = (loans.length ? loans : defaults.loans).map((loan) => fit(loan, { ...defaults.loans[0], statement: null }, "loans", unknown)) as AnalysisRequest["loans"];
  const line = { ...defaults.cost_lines[0], id: "", label: "", amount_cents: 0 };
  const lines = Array.isArray(inputs.cost_lines) ? inputs.cost_lines : [];
  inputs.cost_lines = lines.map((each) => fit(each, line, "cost_lines", unknown)) as AnalysisRequest["cost_lines"];
  return {
    scenario: {
      id: typeof raw.id === "string" ? raw.id : newId(),
      name: typeof raw.name === "string" && raw.name.trim() ? raw.name.slice(0, 80) : "Saved property",
      savedAt: typeof raw.savedAt === "string" ? raw.savedAt : new Date().toISOString(),
      version: 1,
      inputs,
    },
    unknown,
  };
}

/** A new scenario id. Works on plain http too, where randomUUID is missing. */
export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** Every saved property. One that can't be read is left out and doesn't lose the others. */
export function load(defaults: AnalysisRequest): Scenario[] {
  const list = stored<unknown>(KEY, null);
  const read = !Array.isArray(list) ? [] : list.flatMap((raw) => {
    try {
      return [migrate(raw, defaults).scenario];
    } catch {
      return [];
    }
  });
  // The next save writes only what was read, so the rest is kept beside it first.
  try {
    const text = localStorage.getItem(KEY);
    if (text !== null && read.length < (Array.isArray(list) ? list.length : 1)) localStorage.setItem(`${KEY}.unreadable`, text);
  } catch {
    // Storage is blocked: nothing was read, and nothing can be kept.
  }
  return read;
}

/** Save every property. False when storage is blocked or full. */
export const save = (list: Scenario[]): boolean => store(KEY, list);

/** Remove everything this page keeps in the browser: properties, refinance offers, the deposit plan and column choices. Returns it for an undo. */
export function clearAll(): Record<string, string> {
  try {
    const kept = Object.fromEntries(Object.keys(localStorage).filter((key) => key.startsWith(PREFIX)).map((key) => [key, localStorage.getItem(key)!]));
    for (const key of Object.keys(kept)) localStorage.removeItem(key);
    return kept;
  } catch {
    return {};
  }
}

/** Put back what clearAll() removed. */
export function restoreAll(kept: Record<string, string>): void {
  try {
    for (const [key, text] of Object.entries(kept)) localStorage.setItem(key, text);
  } catch {
    // Storage is blocked, so there was nothing to bring back.
  }
}

/** Read an exported property, or a backup with several. All of them have to be readable. */
export function parseFile(text: string, defaults: AnalysisRequest): Scenario[] {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    raw = null;
  }
  if (!Array.isArray(raw) || !raw.length) return [parse(text, defaults)];
  return raw.map((each) => parse(JSON.stringify(each), defaults));
}

/** Read an exported file. Throws a message to show the user. */
export function parse(text: string, defaults: AnalysisRequest): Scenario {
  if (text.length > MAX_FILE) throw new Error("This file is too large to be a saved property.");
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("This file isn't a saved property.");
  }
  const { scenario, unknown } = migrate(raw, defaults);
  if (unknown.length) throw new Error(`This file has a field this page doesn't know: ${unknown[0]}. Nothing was changed.`);
  return { ...scenario, id: newId() };
}
