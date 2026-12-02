export const REPAYMENTS_PER_YEAR = {
  monthly: 12,
  fortnightly: 26,
  weekly: 52,
};

const roundToCents = (value) => Math.round(value * 100) / 100;

export const formatAud = (value) =>
  new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD' }).format(value);

export const calculateLvr = (loanAmount, propertyValue) => {
  if (!propertyValue || propertyValue <= 0) return 0;
  return (loanAmount / propertyValue) * 100;
};

export const estimateLmi = (loanAmount, lvr) => {
  if (lvr <= 80) return 0;
  const rate = lvr <= 85 ? 0.008 : lvr <= 90 ? 0.016 : lvr <= 95 ? 0.028 : 0.04;
  return roundToCents(loanAmount * rate);
};

const STATE_STAMP_DUTY_RULES = {
  NSW: [
    { upto: 17000, base: 0, rate: 0.0125 },
    { upto: 36000, base: 212, rate: 0.015 },
    { upto: 97000, base: 497, rate: 0.0175 },
    { upto: 364000, base: 1564, rate: 0.035 },
    { upto: 1212000, base: 10909, rate: 0.045 },
    { upto: Infinity, base: 48909, rate: 0.055 },
  ],
  // VIC general rates. `flat` = the rate applies to the whole value, not the part above the threshold.
  VIC: [
    { upto: 25000, base: 0, rate: 0.014 },
    { upto: 130000, base: 350, rate: 0.024 },
    { upto: 960000, base: 2870, rate: 0.06 },
    { upto: 2000000, flat: true, rate: 0.055 },
    { upto: Infinity, base: 110000, rate: 0.065 },
  ],
  // QLD transfer duty, general rate (Queensland Revenue Office schedule).
  QLD: [
    { upto: 5000, base: 0, rate: 0 },
    { upto: 75000, base: 0, rate: 0.015 },
    { upto: 540000, base: 1050, rate: 0.035 },
    { upto: 1000000, base: 17325, rate: 0.045 },
    { upto: Infinity, base: 38025, rate: 0.0575 },
  ],
};

export const estimateStampDuty = (propertyValue, state) => {
  if (!Number.isFinite(propertyValue) || propertyValue <= 0) return 0;

  const tiers = STATE_STAMP_DUTY_RULES[state] ?? STATE_STAMP_DUTY_RULES.NSW;
  let lower = 0;

  for (const tier of tiers) {
    if (propertyValue <= tier.upto) {
      const duty = tier.flat ? propertyValue * tier.rate : tier.base + (propertyValue - lower) * tier.rate;
      return roundToCents(Math.max(0, duty));
    }
    lower = tier.upto;
  }

  return 0;
};

export const calculateRepayment = ({ principal, annualRate, years, frequency }) => {
  const periodsPerYear = REPAYMENTS_PER_YEAR[frequency];
  if (!periodsPerYear) return 0;
  if (!principal || principal <= 0 || !years || years <= 0) return 0;

  const totalPeriods = years * periodsPerYear;
  const periodicRate = annualRate / 100 / periodsPerYear;

  if (periodicRate === 0) {
    return principal / totalPeriods;
  }

  return (
    (principal * periodicRate * Math.pow(1 + periodicRate, totalPeriods)) /
    (Math.pow(1 + periodicRate, totalPeriods) - 1)
  );
};

/**
 * How often the lender re-reads the balance when accruing interest. Interest accrues daily at rate/365 on the
 * balance as at the latest snapshot and is charged at each repayment. AU lenders use daily reducing balance;
 * coarser bases (e.g. monthly reducing, common in older Indian loans) ignore repayments made mid-block.
 */
export const INTEREST_BASES = ['daily', 'weekly', 'monthly'];
const BASIS_BLOCK_DAYS = { daily: 1, weekly: 7, monthly: 365 / 12 };
const DAYS_PER_YEAR = 365; // ponytail: no leap years; a 366-day year shifts interest by ~0.3% that year.

const makeBasisAccrual = (interestBasis, annualRate, periodsPerYear) => {
  if (!interestBasis) return null;
  if (!BASIS_BLOCK_DAYS[interestBasis]) {
    throw new Error(`Invalid interest basis: ${interestBasis}. Must be one of: ${INTEREST_BASES.join(', ')}`);
  }
  const blockDays = BASIS_BLOCK_DAYS[interestBasis];
  const dailyRate = annualRate / 100 / DAYS_PER_YEAR;
  // Deliberately stateful: under a coarse basis the snapshot is the balance at the last block boundary, which can
  // fall in an earlier repayment period (e.g. month start for weekly repayments). So periods must arrive in order.
  let block = 0;
  let snapshot = 0;
  let lastPeriod = 0;

  // Interest for repayment period `period` (1-based), given the interest base at the start of that period.
  return (period, interestBase) => {
    if (period !== lastPeriod + 1) throw new Error('Interest accrual must be called for consecutive periods');
    lastPeriod = period;
    const startDay = Math.round(((period - 1) * DAYS_PER_YEAR) / periodsPerYear);
    const endDay = Math.round((period * DAYS_PER_YEAR) / periodsPerYear);
    let interest = 0;
    for (let day = startDay; day < endDay; day += 1) {
      while (day >= Math.round(block * blockDays)) {
        snapshot = interestBase;
        block += 1;
      }
      interest += snapshot * dailyRate;
    }
    return interest;
  };
};

/** Accelerated repayments: pay half (fortnightly) or a quarter (weekly) of the monthly repayment. */
const ACCELERATED_DIVISOR = { fortnightly: 2, weekly: 4 };

/**
 * Indicative annual ownership costs by property type (AUD, 2026). Strata schemes usually insure the building
 * through the levies. Sources: NSW Fair Trading strata guidance; Microburbs levy survey (national average
 * about $3.1k–3.8k/yr). Users override these per property.
 */
export const PROPERTY_TYPES = {
  house: {
    label: 'House (Torrens title)',
    strata: false,
    buildingValueShare: 0.35,
    defaults: { strataLevies: 0, councilRates: 2400, buildingInsurance: 2000 },
  },
  apartment: {
    label: 'Apartment / unit (strata)',
    strata: true,
    buildingValueShare: 0.75,
    defaults: { strataLevies: 4000, councilRates: 1500, buildingInsurance: 0 },
  },
  townhouse: {
    label: 'Townhouse (strata or community title)',
    strata: true,
    buildingValueShare: 0.55,
    defaults: { strataLevies: 2500, councilRates: 1800, buildingInsurance: 0 },
  },
  villa: {
    label: 'Villa (strata or community title)',
    strata: true,
    buildingValueShare: 0.5,
    defaults: { strataLevies: 1800, councilRates: 1900, buildingInsurance: 0 },
  },
};

export const calculateOwnershipCosts = ({ strataLevies, councilRates, buildingInsurance }, frequency) => {
  const annual = [strataLevies, councilRates, buildingInsurance].reduce(
    (total, cost) => total + (Number.isFinite(cost) && cost > 0 ? cost : 0),
    0
  );
  return { annual, perPeriod: roundToCents(annual / (REPAYMENTS_PER_YEAR[frequency] ?? 12)) };
};

export const calculateAmortization = ({
  loanAmount,
  annualRate,
  years,
  frequency,
  offsetBalance = 0,
  extraRepayment = 0,
  interestBasis,
  accelerated = false,
}) => {
  const periodsPerYear = REPAYMENTS_PER_YEAR[frequency];
  if (!periodsPerYear) {
    throw new Error(`Invalid frequency: ${frequency}. Must be one of: ${Object.keys(REPAYMENTS_PER_YEAR).join(', ')}`);
  }
  const totalPeriods = years * periodsPerYear;
  const periodicRate = annualRate / 100 / periodsPerYear;
  const acceleratedDivisor = accelerated ? ACCELERATED_DIVISOR[frequency] : undefined;
  const repayment = acceleratedDivisor
    ? calculateRepayment({ principal: loanAmount, annualRate, years, frequency: 'monthly' }) / acceleratedDivisor
    : calculateRepayment({ principal: loanAmount, annualRate, years, frequency });

  let balance = loanAmount;
  let totalInterest = 0;
  const schedule = [];

  const safeExtra = Math.max(0, extraRepayment);
  const safeOffset = Math.max(0, offsetBalance);
  const accrueInterest = makeBasisAccrual(interestBasis, annualRate, periodsPerYear);

  for (let period = 1; period <= totalPeriods && balance > 0.01; period += 1) {
    const interestBase = Math.max(balance - safeOffset, 0);
    const interest = accrueInterest ? accrueInterest(period, interestBase) : interestBase * periodicRate;
    const effectiveRepayment = Math.max(repayment + safeExtra, interest);
    const principalPaid = Math.min(effectiveRepayment - interest, balance);
    balance -= principalPaid;
    totalInterest += interest;

    schedule.push({
      period,
      // Final period pays only what is owed, not the full scheduled amount.
      repayment: roundToCents(interest + principalPaid),
      interestPaid: roundToCents(interest),
      principalPaid: roundToCents(principalPaid),
      balance: roundToCents(Math.max(balance, 0)),
    });
  }

  return {
    repayment: roundToCents(repayment + safeExtra),  // safeExtra = Math.max(0, extraRepayment)
    totalInterest: roundToCents(totalInterest),
    totalPaid: roundToCents(loanAmount + totalInterest),
    periods: schedule.length,
    schedule,
  };
};
