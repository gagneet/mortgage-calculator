// Defaults ported from python/config.json and the python/*.csv inputs.
// The historical anchors are PLACEHOLDER data (see python/README.md): replace with RBA/ABS/CoreLogic series.

export const DEFAULT_CONFIG = {
  market: {
    interest: { longRunMean: 0.055, currentRate: 0.0612, sd: 0.02, floor: 0.0112, ceiling: 0.1112, meanReversion: 0.35 },
    inflation: { longRunMean: 0.026, currentRate: 0.036, sd: 0.018, floor: 0.006, ceiling: 0.066, meanReversion: 0.45 },
    propertyGrowth: { floor: -0.1, ceiling: 0.1, inflationCorrelation: 0.2 },
    rentGrowth: { alphaToInflation: 0.65, sd: 0.025, floor: -0.04, ceiling: 0.12 },
    vacancy: { meanWeeks: 1.5, sdWeeks: 1.5, maxWeeks: 8 },
    costs: {
      propertyManagementRate: 0.07,
      landlordInsuranceStart: 1200,
      councilRatesStart: 2500,
      strataOrRepairsStart: 2500,
      maintenanceBaseRate: 0.006,
      maintenanceShockProbability: 0.08,
      maintenanceShockMin: 4000,
      maintenanceShockMax: 25000,
    },
  },
  tax: {
    marginalTaxRate: 0.47,
    currentCgtDiscount: 0.5,
    proposedMinCgtRate: 0.3,
    proposedCgtUsesIndexation: true,
    negativeGearing: { current: true, proposedEstablished: false, proposedNewBuild: true },
  },
};

export const CITY_ASSUMPTIONS = {
  Australia: { propertyGrowthMean: 0.045, propertyGrowthSd: 0.075, rentGrowthExtraMean: 0.005, landTaxStart: 0, landTaxGrowthExtra: 0 },
  Canberra: { propertyGrowthMean: 0.04, propertyGrowthSd: 0.07, rentGrowthExtraMean: 0.004, landTaxStart: 3500, landTaxGrowthExtra: 0.01 },
  Sydney: { propertyGrowthMean: 0.045, propertyGrowthSd: 0.08, rentGrowthExtraMean: 0.005, landTaxStart: 0, landTaxGrowthExtra: 0 },
  Melbourne: { propertyGrowthMean: 0.035, propertyGrowthSd: 0.08, rentGrowthExtraMean: 0.004, landTaxStart: 0, landTaxGrowthExtra: 0 },
  Brisbane: { propertyGrowthMean: 0.05, propertyGrowthSd: 0.085, rentGrowthExtraMean: 0.006, landTaxStart: 0, landTaxGrowthExtra: 0 },
};

/** Year → observed value. Years present here replace the stochastic draw for that year. */
export const HISTORICAL_ANCHORS = {
  interestRate: { 2018: 0.045, 2019: 0.04, 2020: 0.03, 2021: 0.025, 2022: 0.04, 2023: 0.06, 2024: 0.063, 2025: 0.06, 2026: 0.0612 },
  inflation: { 2018: 0.019, 2019: 0.018, 2020: 0.009, 2021: 0.035, 2022: 0.078, 2023: 0.041, 2024: 0.028, 2025: 0.036, 2026: 0.042 },
  propertyGrowth: {
    Australia: { 2018: -0.05, 2019: 0.03, 2020: 0.04, 2021: 0.1, 2022: -0.05, 2023: 0.07, 2024: 0.05, 2025: 0.04, 2026: 0.03 },
    Canberra: { 2018: -0.02, 2019: 0.03, 2020: 0.05, 2021: 0.1, 2022: 0, 2023: 0.01, 2024: 0.02, 2025: 0.02, 2026: 0.02 },
    Sydney: { 2018: -0.07, 2019: 0.05, 2020: 0.03, 2021: 0.1, 2022: -0.08, 2023: 0.07, 2024: 0.04, 2025: 0.04, 2026: 0.03 },
    Melbourne: { 2018: -0.06, 2019: 0.04, 2020: 0.02, 2021: 0.08, 2022: -0.06, 2023: 0.02, 2024: 0, 2025: 0.02, 2026: 0.02 },
    Brisbane: { 2018: 0, 2019: 0.01, 2020: 0.04, 2021: 0.1, 2022: 0.03, 2023: 0.1, 2024: 0.1, 2025: 0.08, 2026: 0.06 },
  },
};

export const ALTERNATIVE_ASSETS = [
  { asset: 'ASX200_ETF', nominalReturnMean: 0.085, nominalReturnSd: 0.145, cgtDiscount: 0.5, taxRateOnIncome: 0.47 },
  { asset: 'Global_ETF', nominalReturnMean: 0.09, nominalReturnSd: 0.15, cgtDiscount: 0.5, taxRateOnIncome: 0.47 },
  { asset: 'High_Interest_Savings', nominalReturnMean: 0.045, nominalReturnSd: 0.01, cgtDiscount: 0, taxRateOnIncome: 0.47 },
  { asset: 'Super_Balanced', nominalReturnMean: 0.075, nominalReturnSd: 0.09, cgtDiscount: 0, taxRateOnIncome: 0.15 },
];

export const POLICY_MODES = ['current', 'proposed', 'proposed_new_build'];

/** Field defaults for a scenario; callers override what they know. */
export const DEFAULT_SCENARIO = {
  name: 'Investment property',
  city: 'Australia',
  purchaseYear: 2026,
  purchasePrice: 750000,
  weeklyRentStart: 550,
  policyMode: 'current',
  isNewBuild: false,
  lvr: 0.8,
  loanTermYears: 30,
  holdingYears: 20,
  stampDutyRate: 0.045,
  sellingCostRate: 0.02,
  landTaxEnabled: true,
  depreciationEnabled: false,
  buildingValueShare: 0.6,
  capitalWorksRate: 0.025,
  plantDepreciationYears: 10,
  plantValueShare: 0.08,
};

/** The three scenarios shipped in python/scenarios.csv. */
export const EXAMPLE_SCENARIOS = [
  { ...DEFAULT_SCENARIO, name: '2018_buy_500k_rent_500_current_rules', city: 'Canberra', purchaseYear: 2018, purchasePrice: 500000, weeklyRentStart: 500, loanTermYears: 20 },
  { ...DEFAULT_SCENARIO, name: '2027_buy_750k_rent_550_established_proposed', city: 'Canberra', purchaseYear: 2027, policyMode: 'proposed', loanTermYears: 20 },
  { ...DEFAULT_SCENARIO, name: '2027_buy_750k_rent_550_new_build_proposed', city: 'Canberra', purchaseYear: 2027, policyMode: 'proposed_new_build', isNewBuild: true, depreciationEnabled: true, loanTermYears: 20 },
];
