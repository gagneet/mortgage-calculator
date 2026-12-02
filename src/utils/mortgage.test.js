/**
 * Unit tests for src/utils/mortgage.js
 *
 * All functions under test are pure (no I/O, no side effects).
 * Tests are inherently idempotent — no data setup or teardown required.
 */
import {
  REPAYMENTS_PER_YEAR,
  calculateAmortization,
  calculateLvr,
  calculateRepayment,
  estimateLmi,
  estimateStampDuty,
  formatAud,
  INTEREST_BASES,
  PROPERTY_TYPES,
  calculateOwnershipCosts,
} from './mortgage';

// ---------------------------------------------------------------------------
// calculateLvr
// ---------------------------------------------------------------------------
describe('calculateLvr', () => {
  test('returns correct LVR for a standard loan', () => {
    expect(calculateLvr(700000, 875000)).toBeCloseTo(80, 5);
  });

  test('returns 0 when propertyValue is 0', () => {
    expect(calculateLvr(500000, 0)).toBe(0);
  });

  test('returns 0 when propertyValue is negative', () => {
    expect(calculateLvr(500000, -100000)).toBe(0);
  });

  test('returns LVR > 100 when loan exceeds property value', () => {
    expect(calculateLvr(1000000, 800000)).toBeCloseTo(125, 2);
  });
});

// ---------------------------------------------------------------------------
// estimateLmi
// ---------------------------------------------------------------------------
describe('estimateLmi', () => {
  test('returns 0 when LVR is exactly 80', () => {
    expect(estimateLmi(700000, 80)).toBe(0);
  });

  test('returns 0 when LVR is below 80', () => {
    expect(estimateLmi(600000, 75)).toBe(0);
  });

  test('applies 0.8 % rate for LVR 80–85', () => {
    const lmi = estimateLmi(850000, 85);
    expect(lmi).toBeCloseTo(850000 * 0.008, 2);
  });

  test('applies 1.6 % rate for LVR 85–90', () => {
    const lmi = estimateLmi(900000, 90);
    expect(lmi).toBeCloseTo(900000 * 0.016, 2);
  });

  test('applies 2.8 % rate for LVR 90–95', () => {
    const lmi = estimateLmi(950000, 95);
    expect(lmi).toBeCloseTo(950000 * 0.028, 2);
  });

  test('applies 4 % rate for LVR above 95', () => {
    const lmi = estimateLmi(980000, 97);
    expect(lmi).toBeCloseTo(980000 * 0.04, 2);
  });
});

// ---------------------------------------------------------------------------
// estimateStampDuty
// ---------------------------------------------------------------------------
describe('estimateStampDuty', () => {
  describe('NSW brackets', () => {
    test('first bracket ($0–$17 000): 1.25 %', () => {
      expect(estimateStampDuty(10000, 'NSW')).toBeCloseTo(10000 * 0.0125, 2);
    });

    test('mid-range property ($364 001–$1 212 000): base $10 909 + 4.5 %', () => {
      const duty = estimateStampDuty(875000, 'NSW');
      const expected = 10909 + (875000 - 364000) * 0.045;
      expect(duty).toBeCloseTo(expected, 0);
    });

    test('high-value property (> $1 212 000): base $48 909 + 5.5 %', () => {
      const duty = estimateStampDuty(1500000, 'NSW');
      const expected = 48909 + (1500000 - 1212000) * 0.055;
      expect(duty).toBeCloseTo(expected, 0);
    });
  });

  describe('VIC brackets', () => {
    test('lower bracket ($0–$25 000): 1.4 %', () => {
      expect(estimateStampDuty(20000, 'VIC')).toBeCloseTo(20000 * 0.014, 2);
    });

    test('mid bracket ($130 001–$960 000): base $2 870 + 6 %', () => {
      const duty = estimateStampDuty(500000, 'VIC');
      const expected = 2870 + (500000 - 130000) * 0.06;
      expect(duty).toBeCloseTo(expected, 0);
    });
  });

  describe('QLD brackets (T001)', () => {
    test.each([
      [5000, 0],
      [75000, 1050],
      [500000, 15925],
      [540000, 17325],
      [1000000, 38025],
      [1200000, 49525],
    ])('$%i → $%i', (value, expected) => {
      expect(estimateStampDuty(value, 'QLD')).toBeCloseTo(expected, 2);
    });
  });

  describe('VIC $960k–$2M bracket charges 5.5% of the whole value (T002)', () => {
    test.each([
      [960001, 52800.06],
      [1500000, 82500],
      [2000000, 110000],
      [2500000, 142500],
    ])('$%i → $%f', (value, expected) => {
      expect(estimateStampDuty(value, 'VIC')).toBeCloseTo(expected, 2);
    });
  });

  // T003 extends this to NSW once its thresholds are refreshed.
  // VIC is deliberately discontinuous at $960k: above it, 5.5% applies to the whole value.
  describe.each([
    ['QLD', [5000, 75000, 540000, 1000000]],
    ['VIC', [25000, 130000, 2000000]],
  ])('%s brackets are continuous', (state, thresholds) => {
    test.each(thresholds)('at $%i', (threshold) => {
      const below = estimateStampDuty(threshold, state);
      const above = estimateStampDuty(threshold + 1, state);
      expect(above - below).toBeGreaterThanOrEqual(0);
      expect(above - below).toBeLessThan(1);
    });
  });

  describe('all three supported states return non-zero duty', () => {
    test.each([['NSW'], ['VIC'], ['QLD']])('%s', (state) => {
      expect(estimateStampDuty(900000, state)).toBeGreaterThan(0);
    });
  });

  describe('invalid inputs', () => {
    test.each([
      ['zero value', 0, 'NSW'],
      ['negative value', -1000, 'NSW'],
      ['NaN', NaN, 'NSW'],
      ['Infinity', Infinity, 'NSW'],
    ])('%s returns 0', (_label, value, state) => {
      expect(estimateStampDuty(value, state)).toBe(0);
    });
  });

  test('unknown state falls back to NSW rules', () => {
    const nswDuty = estimateStampDuty(900000, 'NSW');
    const unknownDuty = estimateStampDuty(900000, 'SA');
    expect(unknownDuty).toBe(nswDuty);
  });
});

// ---------------------------------------------------------------------------
// calculateRepayment
// ---------------------------------------------------------------------------
describe('calculateRepayment', () => {
  describe('valid inputs', () => {
    test('monthly repayment on a standard loan is in the expected range', () => {
      const repayment = calculateRepayment({
        principal: 500000,
        annualRate: 6,
        years: 30,
        frequency: 'monthly',
      });
      // Standard amortization: ≈ $2 997.75
      expect(repayment).toBeCloseTo(2997.75, 0);
    });

    test('fortnightly repayment is approximately half the monthly payment', () => {
      const monthly = calculateRepayment({ principal: 500000, annualRate: 6, years: 30, frequency: 'monthly' });
      const fortnightly = calculateRepayment({ principal: 500000, annualRate: 6, years: 30, frequency: 'fortnightly' });
      // Fortnightly rate is slightly less (6%/26 vs 6%/12) so fortnightly × 2 < monthly
      expect(fortnightly * 2).toBeLessThan(monthly);
      expect(fortnightly).toBeGreaterThan(monthly * 0.4);
    });

    test('weekly repayment is approximately one quarter of monthly', () => {
      const monthly = calculateRepayment({ principal: 500000, annualRate: 6, years: 30, frequency: 'monthly' });
      const weekly = calculateRepayment({ principal: 500000, annualRate: 6, years: 30, frequency: 'weekly' });
      expect(weekly * 4).toBeLessThan(monthly);
      expect(weekly).toBeGreaterThan(monthly * 0.2);
    });

    test('zero interest rate divides principal evenly', () => {
      const repayment = calculateRepayment({ principal: 360000, annualRate: 0, years: 30, frequency: 'monthly' });
      expect(repayment).toBeCloseTo(360000 / 360, 2);
    });

    test('REPAYMENTS_PER_YEAR exports the correct period counts', () => {
      expect(REPAYMENTS_PER_YEAR.monthly).toBe(12);
      expect(REPAYMENTS_PER_YEAR.fortnightly).toBe(26);
      expect(REPAYMENTS_PER_YEAR.weekly).toBe(52);
    });
  });

  describe('invalid inputs return 0', () => {
    test.each([
      ['unknown frequency', { principal: 500000, annualRate: 6, years: 30, frequency: 'unknown' }],
      ['zero years', { principal: 500000, annualRate: 6, years: 0, frequency: 'monthly' }],
      ['negative years', { principal: 500000, annualRate: 6, years: -1, frequency: 'monthly' }],
      ['zero principal', { principal: 0, annualRate: 6, years: 30, frequency: 'monthly' }],
      ['negative principal', { principal: -100, annualRate: 6, years: 30, frequency: 'monthly' }],
    ])('%s', (_label, args) => {
      expect(calculateRepayment(args)).toBe(0);
    });
  });
});

// ---------------------------------------------------------------------------
// calculateAmortization
// ---------------------------------------------------------------------------
describe('calculateAmortization', () => {
  const BASE_ARGS = {
    loanAmount: 700000,
    annualRate: 6,
    years: 30,
    frequency: 'monthly',
    offsetBalance: 0,
    extraRepayment: 0,
  };

  test('returns the expected shape', () => {
    const result = calculateAmortization(BASE_ARGS);
    expect(result).toHaveProperty('repayment');
    expect(result).toHaveProperty('totalInterest');
    expect(result).toHaveProperty('totalPaid');
    expect(result).toHaveProperty('periods');
    expect(result).toHaveProperty('schedule');
    expect(Array.isArray(result.schedule)).toBe(true);
  });

  test('schedule entries have the correct shape', () => {
    const { schedule } = calculateAmortization(BASE_ARGS);
    const entry = schedule[0];
    expect(entry).toHaveProperty('period', 1);
    expect(entry).toHaveProperty('repayment');
    expect(entry).toHaveProperty('interestPaid');
    expect(entry).toHaveProperty('principalPaid');
    expect(entry).toHaveProperty('balance');
  });

  test('last schedule entry has balance at or near zero', () => {
    const { schedule } = calculateAmortization(BASE_ARGS);
    const last = schedule[schedule.length - 1];
    expect(last.balance).toBeCloseTo(0, 0);
  });

  describe('schedule repayments reconcile with totals (T005)', () => {
    const cases = [
      ['monthly + large extra', { loanAmount: 10000, annualRate: 6, years: 1, frequency: 'monthly', extraRepayment: 3000 }],
      ['fortnightly + offset + extra', { ...BASE_ARGS, frequency: 'fortnightly', offsetBalance: 50000, extraRepayment: 200 }],
      ['weekly, no extras', { ...BASE_ARGS, frequency: 'weekly' }],
    ];

    test.each(cases)('%s: sum of repayments ≈ totalPaid', (_label, args) => {
      const result = calculateAmortization(args);
      const sum = result.schedule.reduce((total, entry) => total + entry.repayment, 0);
      expect(Math.abs(sum - result.totalPaid)).toBeLessThanOrEqual(0.01 * result.periods);
    });

    test.each(cases)('%s: each row repayment = interest + principal', (_label, args) => {
      for (const entry of calculateAmortization(args).schedule) {
        expect(Math.abs(entry.repayment - (entry.interestPaid + entry.principalPaid))).toBeLessThanOrEqual(0.011);
      }
    });
  });

  test('totalPaid ≈ loanAmount + totalInterest', () => {
    const result = calculateAmortization(BASE_ARGS);
    expect(result.totalPaid).toBeCloseTo(result.totalInterest + BASE_ARGS.loanAmount, 0);
  });

  test('period count matches years × periodsPerYear (approximately)', () => {
    const result = calculateAmortization(BASE_ARGS);
    const maxPeriods = BASE_ARGS.years * 12;
    expect(result.periods).toBeLessThanOrEqual(maxPeriods);
    expect(result.periods).toBeGreaterThan(maxPeriods - 2); // within 2 periods due to early payoff
  });

  describe('offset and extra repayment reduce term and interest', () => {
    test('offset + extra repayment reduces total interest and period count', () => {
      const baseline = calculateAmortization({
        ...BASE_ARGS,
        frequency: 'fortnightly',
      });

      const accelerated = calculateAmortization({
        ...BASE_ARGS,
        frequency: 'fortnightly',
        offsetBalance: 40000,
        extraRepayment: 200,
      });

      expect(accelerated.totalInterest).toBeLessThan(baseline.totalInterest);
      expect(accelerated.periods).toBeLessThan(baseline.periods);
    });
  });

  describe('negative values are clamped to zero', () => {
    test('negative extraRepayment behaves as zero', () => {
      const withZero = calculateAmortization({ ...BASE_ARGS, extraRepayment: 0 });
      const withNegative = calculateAmortization({ ...BASE_ARGS, extraRepayment: -500 });
      expect(withNegative.totalInterest).toBeCloseTo(withZero.totalInterest, 0);
      expect(withNegative.periods).toBe(withZero.periods);
    });

    test('negative offsetBalance behaves as zero', () => {
      const withZero = calculateAmortization({ ...BASE_ARGS, offsetBalance: 0 });
      const withNegative = calculateAmortization({ ...BASE_ARGS, offsetBalance: -10000 });
      expect(withNegative.totalInterest).toBeCloseTo(withZero.totalInterest, 0);
      expect(withNegative.periods).toBe(withZero.periods);
    });
  });

  describe('all three frequencies produce a complete schedule', () => {
    test.each([['monthly'], ['fortnightly'], ['weekly']])('%s', (frequency) => {
      const result = calculateAmortization({ ...BASE_ARGS, frequency });
      expect(result.periods).toBeGreaterThan(0);
      expect(result.totalInterest).toBeGreaterThan(0);
      expect(result.schedule.length).toBe(result.periods);
    });
  });

  test('throws for invalid frequency', () => {
    expect(() =>
      calculateAmortization({ ...BASE_ARGS, frequency: 'daily' })
    ).toThrow(/Invalid frequency/);
  });

  test('offset larger than balance eliminates all interest', () => {
    const result = calculateAmortization({
      ...BASE_ARGS,
      loanAmount: 100000,
      offsetBalance: 200000, // fully covers the loan — zero interest each period
    });
    // Interest base = max(balance - offset, 0) = 0 throughout
    expect(result.totalInterest).toBe(0);
    // Repayment amount is still the standard formula value, so the loan
    // takes multiple periods to amortise (principal only, no interest drag).
    // It finishes well before the 30-year (360-period) maximum.
    expect(result.periods).toBeGreaterThan(0);
    expect(result.periods).toBeLessThan(BASE_ARGS.years * 12);
  });
});

// ---------------------------------------------------------------------------
// formatAud
// ---------------------------------------------------------------------------
describe('formatAud', () => {
  test('formats a positive number as AUD', () => {
    const formatted = formatAud(1234.56);
    expect(formatted).toMatch(/\$1,234\.56/);
  });

  test('formats zero as AUD', () => {
    expect(formatAud(0)).toMatch(/\$0\.00/);
  });

  test('formats large numbers with thousands separator', () => {
    const formatted = formatAud(1000000);
    expect(formatted).toMatch(/\$1,000,000\.00/);
  });
});

// ---------------------------------------------------------------------------
// Interest calculation basis (daily / weekly / monthly reducing balance)
// ---------------------------------------------------------------------------
describe('calculateAmortization with interestBasis', () => {
  const LOAN = { loanAmount: 600000, annualRate: 6, years: 30 };
  const run = (frequency, interestBasis, extra = {}) =>
    calculateAmortization({ ...LOAN, frequency, interestBasis, ...extra });

  test('INTEREST_BASES lists daily, weekly and monthly', () => {
    expect(INTEREST_BASES).toEqual(['daily', 'weekly', 'monthly']);
  });

  test('monthly repayments: every basis gives (near) the same interest as the per-period model', () => {
    const legacy = calculateAmortization({ ...LOAN, frequency: 'monthly' }).totalInterest;
    for (const basis of INTEREST_BASES) {
      expect(Math.abs(run('monthly', basis).totalInterest - legacy) / legacy).toBeLessThan(0.001);
    }
  });

  test.each(['weekly', 'fortnightly'])(
    '%s repayments: monthly-reducing costs more interest than daily-reducing',
    (frequency) => {
      const daily = run(frequency, 'daily');
      const monthly = run(frequency, 'monthly');
      expect(monthly.totalInterest).toBeGreaterThan(daily.totalInterest * 1.001);
      expect(monthly.periods).toBeGreaterThanOrEqual(daily.periods);
    }
  );

  test('weekly repayments: weekly-reducing ≈ daily-reducing', () => {
    const daily = run('weekly', 'daily').totalInterest;
    expect(Math.abs(run('weekly', 'weekly').totalInterest - daily) / daily).toBeLessThan(0.002);
  });

  test('daily basis with weekly repayments matches a day-by-day hand calculation for the first period', () => {
    const { schedule } = run('weekly', 'daily');
    expect(schedule[0].interestPaid).toBeCloseTo((600000 * 0.06 * 7) / 365, 2);
  });

  test('offset reduces the interest base under every basis', () => {
    for (const basis of INTEREST_BASES) {
      expect(run('monthly', basis, { offsetBalance: 100000 }).totalInterest).toBeLessThan(run('monthly', basis).totalInterest);
    }
  });

  test.each(INTEREST_BASES)('%s basis: rows reconcile and the loan pays off', (basis) => {
    const result = run('fortnightly', basis, { extraRepayment: 100 });
    const sum = result.schedule.reduce((total, entry) => total + entry.repayment, 0);
    expect(Math.abs(sum - result.totalPaid)).toBeLessThanOrEqual(0.01 * result.periods);
    expect(result.schedule[result.schedule.length - 1].balance).toBe(0);
  });

  test('rejects an unknown basis', () => {
    expect(() => run('monthly', 'hourly')).toThrow(/interest basis/i);
  });
});

// ---------------------------------------------------------------------------
// Accelerated repayments (T012)
// ---------------------------------------------------------------------------
describe('accelerated repayments (T012)', () => {
  const LOAN = { loanAmount: 600000, annualRate: 6, years: 30, interestBasis: 'daily' };
  const monthly = calculateAmortization({ ...LOAN, frequency: 'monthly' });

  test.each([
    ['fortnightly', 2],
    ['weekly', 4],
  ])('%s accelerated repayment = monthly / %i', (frequency, divisor) => {
    const result = calculateAmortization({ ...LOAN, frequency, accelerated: true });
    expect(result.repayment).toBeCloseTo(monthly.repayment / divisor, 2);
  });

  test('accelerated fortnightly pays off years earlier with far less interest', () => {
    const result = calculateAmortization({ ...LOAN, frequency: 'fortnightly', accelerated: true });
    const years = result.periods / 26;
    expect(years).toBeLessThan(26);
    expect(years).toBeGreaterThan(23);
    expect(result.totalInterest).toBeLessThan(monthly.totalInterest - 100000);
  });

  test('accelerated is ignored for monthly; non-accelerated behaviour unchanged', () => {
    expect(calculateAmortization({ ...LOAN, frequency: 'monthly', accelerated: true })).toEqual(monthly);
    const plain = calculateAmortization({ ...LOAN, frequency: 'fortnightly' });
    expect(plain.repayment).not.toBeCloseTo(monthly.repayment / 2, 0);
  });
});

// ---------------------------------------------------------------------------
// Property types and ownership costs
// ---------------------------------------------------------------------------
describe('property types and ownership costs', () => {
  test('house, apartment, townhouse and villa are supported; only strata types default to levies', () => {
    expect(Object.keys(PROPERTY_TYPES)).toEqual(['house', 'apartment', 'townhouse', 'villa']);
    expect(PROPERTY_TYPES.house.defaults.strataLevies).toBe(0);
    for (const type of ['apartment', 'townhouse', 'villa']) {
      expect(PROPERTY_TYPES[type].strata).toBe(true);
      expect(PROPERTY_TYPES[type].defaults.strataLevies).toBeGreaterThan(0);
    }
  });

  test('apartment building insurance is covered by strata levies', () => {
    expect(PROPERTY_TYPES.apartment.defaults.buildingInsurance).toBe(0);
    expect(PROPERTY_TYPES.house.defaults.buildingInsurance).toBeGreaterThan(0);
  });

  test('calculateOwnershipCosts converts annual costs to the repayment frequency', () => {
    const costs = { strataLevies: 5200, councilRates: 2600, buildingInsurance: 0 };
    expect(calculateOwnershipCosts(costs, 'weekly')).toEqual({ annual: 7800, perPeriod: 150 });
    expect(calculateOwnershipCosts(costs, 'monthly')).toEqual({ annual: 7800, perPeriod: 650 });
  });

  test('negative or missing costs count as zero', () => {
    expect(calculateOwnershipCosts({ strataLevies: -100, councilRates: undefined, buildingInsurance: 1200 }, 'monthly')).toEqual({
      annual: 1200,
      perPeriod: 100,
    });
  });
});

