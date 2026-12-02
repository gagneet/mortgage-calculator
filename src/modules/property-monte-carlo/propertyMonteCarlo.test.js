import fs from 'fs';
import path from 'path';
import golden from './golden.fixture.json';
import {
  DEFAULT_CONFIG,
  EXAMPLE_SCENARIOS,
  annualPayment,
  cgtTax,
  createRng,
  irr,
  negativeGearingAllowed,
  quantile,
  runMonteCarlo,
  shareOf,
  simulateAlternativeAssets,
  simulatePropertyRun,
} from './index';

const zeroVolatility = () => {
  const config = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
  config.market.interest.sd = 0;
  config.market.inflation.sd = 0;
  config.market.rentGrowth.sd = 0;
  config.market.vacancy.sdWeeks = 0;
  config.market.costs.maintenanceShockProbability = 0;
  return config;
};

describe('parity with the Python reference (python/make_golden.py)', () => {
  const POLICY = { current: false, proposed: false, proposed_new_build: true };

  describe.each(Object.entries(golden.cases))('%s', (_case, { scenario, expected }) => {
    test.each(Object.keys(POLICY))('%s', (policyMode) => {
      const { result } = simulatePropertyRun({
        scenario: { ...scenario, policyMode, isNewBuild: POLICY[policyMode], plantValueShare: 0.08 },
        city: golden.city,
        anchors: {},
        config: zeroVolatility(),
        rng: createRng(1),
      });
      for (const [key, value] of Object.entries(expected[policyMode])) {
        expect([key, result[key]]).toEqual([key, expect.closeTo(value, 4)]);
      }
    });
  });
});

describe('finance helpers', () => {
  test('annualPayment matches the annuity formula and handles 0%', () => {
    expect(annualPayment(100000, 0.05, 10)).toBeCloseTo(12950.46, 2);
    expect(annualPayment(100000, 0, 10)).toBe(10000);
    expect(annualPayment(0, 0.05, 10)).toBe(0);
  });

  test('irr finds the rate and returns NaN without a sign change', () => {
    expect(irr([-100, 110])).toBeCloseTo(0.1, 6);
    expect(irr([-1000, 300, 400, 500])).toBeCloseTo(0.0889633947, 6);
    expect(irr([100, 100])).toBeNaN();
  });

  test('quantile interpolates like pandas and ignores NaN', () => {
    expect(quantile([4, 1, 3, 2], 0.1)).toBeCloseTo(1.3, 10);
    expect(quantile([1, 2, NaN, 3], 0.5)).toBe(2);
    expect(quantile([], 0.5)).toBeNaN();
  });

  test('createRng is deterministic per seed with roughly standard normals', () => {
    const a = createRng(7);
    const b = createRng(7);
    expect([a.random(), a.random()]).toEqual([b.random(), b.random()]);
    const rng = createRng(1);
    const draws = Array.from({ length: 20000 }, () => rng.normal(0, 1));
    const mean = draws.reduce((s, v) => s + v, 0) / draws.length;
    const sd = Math.sqrt(draws.reduce((s, v) => s + (v - mean) ** 2, 0) / draws.length);
    expect(Math.abs(mean)).toBeLessThan(0.03);
    expect(sd).toBeCloseTo(1, 1);
  });
});

describe('review fixes (Amazon Q, PR #27)', () => {
  test('shareOf ignores NaN in numerator and denominator', () => {
    expect(shareOf([0.01, NaN, 0.05, NaN], (v) => v < 0.03)).toBe(0.5);
    expect(shareOf([NaN, NaN], (v) => v < 0.03)).toBeNaN();
  });

  test('each alternative asset has its own random stream: subsets and reordering do not change results', () => {
    const results = runMonteCarlo({ runs: 50, alternativeAssets: false }).results;
    const [a, b] = [
      { asset: 'A', nominalReturnMean: 0.08, nominalReturnSd: 0.15, cgtDiscount: 0.5, taxRateOnIncome: 0.47 },
      { asset: 'B', nominalReturnMean: 0.05, nominalReturnSd: 0.05, cgtDiscount: 0, taxRateOnIncome: 0.47 },
    ];
    const both = simulateAlternativeAssets(results, 20, { assets: [a, b] });
    const reversed = simulateAlternativeAssets(results, 20, { assets: [b, a] });
    const onlyB = simulateAlternativeAssets(results, 20, { assets: [b] });
    expect(onlyB[0]).toEqual(both[1]);
    expect(reversed[0]).toEqual(both[1]);
  });
});

describe('tax rules', () => {
  const tax = DEFAULT_CONFIG.tax;

  test.each([
    ['current', false, true],
    ['proposed', false, false],
    ['proposed', true, true],
    ['proposed_new_build', false, true],
  ])('negative gearing for %s (new build %s) → %s', (mode, newBuild, allowed) => {
    expect(negativeGearingAllowed(mode, newBuild, tax)).toBe(allowed);
  });

  test('current CGT: 50% discount at marginal rate; proposed: indexed gain at 30%', () => {
    expect(cgtTax('current', 1000000, 600000, 1.3, tax)).toBeCloseTo(400000 * 0.5 * 0.47, 6);
    expect(cgtTax('proposed', 1000000, 600000, 1.3, tax)).toBeCloseTo((1000000 - 780000) * 0.3, 6);
    expect(cgtTax('current', 500000, 600000, 1.3, tax)).toBe(0);
  });
});

describe('runMonteCarlo', () => {
  const run = () => runMonteCarlo({ scenario: EXAMPLE_SCENARIOS[1], runs: 300, seed: 11 });

  test('is reproducible for a seed', () => {
    expect(run().summary).toEqual(run().summary);
  });

  test('returns ordered percentile bands, probabilities and one yearly row per holding year', () => {
    const { summary, yearly, alternatives, results } = run();
    expect(results).toHaveLength(300);
    expect(yearly).toHaveLength(EXAMPLE_SCENARIOS[1].holdingYears);
    expect(yearly[0].year).toBe(2027);
    for (const metric of ['salePrice', 'realProfitAfterTax', 'irr']) {
      expect(summary[metric].p10).toBeLessThanOrEqual(summary[metric].p50);
      expect(summary[metric].p50).toBeLessThanOrEqual(summary[metric].p90);
    }
    expect(summary.probRealLoss).toBeGreaterThanOrEqual(0);
    expect(summary.probRealLoss).toBeLessThanOrEqual(1);
    expect(alternatives.map((a) => a.asset)).toEqual(['ASX200_ETF', 'Global_ETF', 'High_Interest_Savings', 'Super_Balanced']);
  });

  test('historical anchors fix the early years (2018 purchase)', () => {
    const { yearly } = runMonteCarlo({ scenario: EXAMPLE_SCENARIOS[0], runs: 50, alternativeAssets: false });
    expect(yearly[0].interestRate.p10).toBe(0.045);
    expect(yearly[0].interestRate.p90).toBe(0.045);
  });

  test('rejects unknown cities and bad run counts', () => {
    expect(() => runMonteCarlo({ scenario: { city: 'Perth' } })).toThrow(/Unknown city/);
    expect(() => runMonteCarlo({ runs: 0 })).toThrow(/runs/);
  });
});

test('core module stays standalone: no imports from outside its folder, no React', () => {
  const core = ['index.js', 'simulate.js', 'model.js', 'finance.js', 'rng.js', 'defaults.js'];
  for (const file of core) {
    const source = fs.readFileSync(path.join(__dirname, file), 'utf8');
    const imports = [...source.matchAll(/from '([^']+)'/g)].map((m) => m[1]);
    expect([file, imports.filter((spec) => !spec.startsWith('./'))]).toEqual([file, []]);
  }
});
