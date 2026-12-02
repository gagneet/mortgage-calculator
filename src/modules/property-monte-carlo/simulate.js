// Many-path runner and summaries, ported from python/run_model.py, analysis_outputs.py and alternative_assets.py.
import { ALTERNATIVE_ASSETS, CITY_ASSUMPTIONS, DEFAULT_CONFIG, DEFAULT_SCENARIO, HISTORICAL_ANCHORS } from './defaults';
import { quantile, shareOf } from './finance';
import { simulatePropertyRun } from './model';
import { createRng } from './rng';

const SUMMARY_METRICS = [
  'salePrice',
  'totalRentReceived',
  'totalMortgagePayments',
  'totalInterestPaid',
  'totalOpexCash',
  'totalLandTax',
  'totalDepreciationDeductions',
  'totalNegativeGearingRefunds',
  'totalRentalIncomeTax',
  'cgtTaxPayable',
  'totalCashContributed',
  'nominalProfitAfterTax',
  'realProfitAfterTax',
  'irr',
];

const YEARLY_METRICS = ['propertyValue', 'weeklyRent', 'interestRate', 'inflation', 'loanBalance', 'cashflowBeforeSale'];

const bands = (values) => ({
  p10: quantile(values, 0.1),
  p50: quantile(values, 0.5),
  p90: quantile(values, 0.9),
  mean: values.reduce((s, v) => s + (Number.isNaN(v) ? 0 : v), 0) / values.filter((v) => !Number.isNaN(v)).length,
});

// Per-asset stream keyed by name, so adding, removing or reordering assets leaves the others' draws unchanged.
const nameSeed = (name) => [...name].reduce((hash, ch) => (Math.imul(hash, 31) + ch.charCodeAt(0)) >>> 0, 0);

export const simulateAlternativeAssets = (results, holdingYears, { assets = ALTERNATIVE_ASSETS, seed = 42 } = {}) => {
  if (holdingYears <= 0) return [];
  return assets.map((asset) => {
    const rng = createRng((seed + 999 + nameSeed(asset.asset)) >>> 0);
    const realValues = [];
    for (const property of results) {
      const contributed = Math.max(0, property.totalCashContributed);
      const annualContribution = contributed / holdingYears;
      let value = 0;
      for (let year = 0; year < holdingYears; year += 1) {
        value += annualContribution;
        const annualReturn = Math.min(0.5, Math.max(-0.5, rng.normal(asset.nominalReturnMean, asset.nominalReturnSd)));
        value *= 1 + annualReturn;
      }
      const tax = Math.max(0, value - contributed) * (1 - asset.cgtDiscount) * asset.taxRateOnIncome;
      realValues.push((value - tax) / property.cumulativeInflationFactor);
    }
    return { asset: asset.asset, realAfterTaxValue: bands(realValues) };
  });
};

/**
 * Run the Monte Carlo for one scenario.
 *
 * @param {object} options
 * @param {object} [options.scenario]   partial scenario; merged over DEFAULT_SCENARIO
 * @param {number} [options.runs=2000]
 * @param {number} [options.seed=42]
 * @param {object} [options.config]     full config; defaults to DEFAULT_CONFIG
 * @param {object} [options.cities]     city table; defaults to CITY_ASSUMPTIONS
 * @param {object} [options.anchors]    historical anchors; defaults to HISTORICAL_ANCHORS
 * @param {object[]|false} [options.alternativeAssets]  benchmark assets, or false to skip
 */
export const runMonteCarlo = ({
  scenario: scenarioOverrides = {},
  runs = 2000,
  seed = 42,
  config = DEFAULT_CONFIG,
  cities = CITY_ASSUMPTIONS,
  anchors = HISTORICAL_ANCHORS,
  alternativeAssets = ALTERNATIVE_ASSETS,
} = {}) => {
  const scenario = { ...DEFAULT_SCENARIO, ...scenarioOverrides };
  const city = cities[scenario.city];
  if (!city) throw new Error(`Unknown city '${scenario.city}'. Known: ${Object.keys(cities).join(', ')}`);
  if (!Number.isInteger(runs) || runs < 1) throw new Error('runs must be a positive integer');

  const runAnchors = {
    interestRate: anchors.interestRate,
    inflation: anchors.inflation,
    propertyGrowth: anchors.propertyGrowth?.[scenario.city],
  };
  const rng = createRng(seed);
  const results = [];
  const yearly = Array.from({ length: scenario.holdingYears }, () =>
    Object.fromEntries(YEARLY_METRICS.map((metric) => [metric, []]))
  );

  // ponytail: runs on the calling thread; move to a Web Worker if UI runs above ~20k paths feel slow.
  for (let run = 0; run < runs; run += 1) {
    const { result, years } = simulatePropertyRun({ scenario, city, anchors: runAnchors, config, rng });
    results.push(result);
    years.forEach((row, i) => YEARLY_METRICS.forEach((metric) => yearly[i][metric].push(row[metric])));
  }

  const column = (metric) => results.map((r) => r[metric]);
  const realProfit = column('realProfitAfterTax');
  const irrs = column('irr');

  return {
    scenario,
    runs,
    seed,
    summary: {
      ...Object.fromEntries(SUMMARY_METRICS.map((metric) => [metric, bands(column(metric))])),
      probRealLoss: shareOf(realProfit, (v) => v < 0),
      probIrrBelow3pct: shareOf(irrs, (v) => v < 0.03),
      probIrrAbove7pct: shareOf(irrs, (v) => v > 0.07),
    },
    yearly: yearly.map((metrics, i) => ({
      year: scenario.purchaseYear + i,
      ...Object.fromEntries(YEARLY_METRICS.map((metric) => [metric, bands(metrics[metric])])),
    })),
    alternatives: alternativeAssets ? simulateAlternativeAssets(results, scenario.holdingYears, { assets: alternativeAssets, seed }) : [],
    results,
  };
};
