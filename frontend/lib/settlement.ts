// @featuretrace:property-analysis — whether a settlement statement adds up, and the buying costs it gives
// Layer: frontend
// Data flow: SettlementInputs -> balanceDue(), buyingCosts() -> AnalysisRequest.purchase
// Related: frontend/components/SettlementInputs.tsx, frontend/lib/api.ts
import type { AnalysisRequest, Settlement } from "./api";

/** A statement with nothing entered but the price. */
export const newSettlement = (price_cents: number): Settlement => ({
  price_cents, deposits: [], rates_cents: 0, water_cents: 0, strata_cents: 0, certificate_cents: 0, platform_cents: 0,
  changes_cents: 0, allowance_cents: 0, balance_due_cents: 0,
});

/** What should be left to pay the seller on the day. */
export const balanceDue = (s: Settlement) =>
  s.price_cents - s.deposits.reduce((sum, part) => sum + part.amount_cents, 0) + s.rates_cents + s.water_cents + s.strata_cents
  + s.certificate_cents + s.platform_cents + s.changes_cents - s.allowance_cents;

/** Where each line belongs. Every line is used once, and it replaces what was there. */
export const buyingCosts = (s: Settlement): Pick<AnalysisRequest["purchase"], "searches_cents" | "adjustments_cents" | "building_work_cents" | "rebate_cents"> => ({
  searches_cents: s.certificate_cents + s.platform_cents,
  adjustments_cents: s.rates_cents + s.water_cents + s.strata_cents,
  building_work_cents: s.changes_cents,
  rebate_cents: s.allowance_cents,
});
