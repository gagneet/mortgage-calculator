// @featuretrace:property-analysis — what a real amount says about later years
// Layer: frontend
// Data flow: a cost line or rent -> plannedCents(), looksOneOff() -> CostsView
// Related: frontend/components/views/CostsView.tsx, backend/app/calculations/ledger.py
import type { AnalysisRequest } from "./api";
import { taxYearOf } from "./dates";

/** Roughly what was planned for a tax year, before any real amount. Only good enough to spot an unusual one. */
export function plannedCents(inputs: AnalysisRequest, id: string, year: number): number {
  const owned = Math.max(0, year - taxYearOf(inputs.purchase.settlement_date));
  const { income } = inputs;
  const rent = income.weekly_rent_cents * (52 - income.vacancy_weeks) * (1 + income.growth_rate) ** owned;
  if (id === "rent") return rent;
  if (id === "management") return rent * income.management_rate;
  const line = inputs.cost_lines.find((each) => each.id === id);
  return line ? line.amount_cents * (1 + (line.growth_rate ?? inputs.cost_growth_rate)) ** Math.max(0, owned + 2 - line.grows_from_year) : 0;
}

/** More than one and a half times the plan, so it may be a special levy or a big repair. */
export const looksOneOff = (actual: number, planned: number) => planned > 0 && actual > planned * 1.5;
