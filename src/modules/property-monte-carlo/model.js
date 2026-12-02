// Single-path investment property simulation, ported from python/property_model.py.
import { annualPayment, clippedNormal, irr, meanRevertingNext } from './finance';

// Under the proposed regime a new build keeps negative gearing whichever proposed mode is chosen (same as Python).
export const negativeGearingAllowed = (policyMode, isNewBuild, tax) => {
  const ng = tax.negativeGearing;
  if (policyMode === 'current') return ng.current;
  if (policyMode === 'proposed_new_build' || isNewBuild) return ng.proposedNewBuild;
  return ng.proposedEstablished;
};

export const cgtTax = (policyMode, salePrice, purchasePrice, inflationFactor, tax) => {
  const gain = Math.max(0, salePrice - purchasePrice);
  if (policyMode === 'current') return gain * tax.currentCgtDiscount * tax.marginalTaxRate;
  if (tax.proposedCgtUsesIndexation) {
    return Math.max(0, salePrice - purchasePrice * inflationFactor) * tax.proposedMinCgtRate;
  }
  return gain * tax.proposedMinCgtRate;
};

/**
 * @param {object} args
 * @param {object} args.scenario  see DEFAULT_SCENARIO
 * @param {object} args.city      one CITY_ASSUMPTIONS entry
 * @param {object} args.anchors   { interestRate: {year: v}, inflation: {year: v}, propertyGrowth: {year: v} } (property growth already for this city)
 * @param {object} args.config    see DEFAULT_CONFIG
 * @param {object} args.rng       from createRng()
 * @returns {{ result: object, years: object[] }}
 */
export const simulatePropertyRun = ({ scenario, city, anchors, config, rng }) => {
  const { market, tax } = config;
  const { costs } = market;
  const {
    purchaseYear,
    purchasePrice,
    lvr,
    loanTermYears,
    holdingYears,
    policyMode,
    isNewBuild,
  } = scenario;
  const rateAnchor = anchors.interestRate ?? {};
  const inflationAnchor = anchors.inflation ?? {};
  const growthAnchor = anchors.propertyGrowth ?? {};

  const loan = purchasePrice * lvr;
  const deposit = purchasePrice - loan;
  const buyCost = purchasePrice * scenario.stampDutyRate;
  const ngAllowed = negativeGearingAllowed(policyMode, isNewBuild, tax);

  let weeklyRent = scenario.weeklyRentStart;
  let balance = loan;
  let propertyValue = purchasePrice;
  let inflationFactor = 1;
  let currentInterest = rateAnchor[purchaseYear] ?? market.interest.currentRate;
  let currentInflation = inflationAnchor[purchaseYear] ?? market.inflation.currentRate;

  const totals = {
    rent: 0,
    mortgage: 0,
    interest: 0,
    principal: 0,
    opex: 0,
    landTax: 0,
    depreciation: 0,
    taxRefunds: 0,
    rentalTax: 0,
    carriedLosses: 0,
  };
  const years = [];
  const cashflows = [-(deposit + buyCost)];

  for (let i = 0; i < holdingYears; i += 1) {
    const year = purchaseYear + i;
    const yearsRemaining = Math.max(1, loanTermYears - i);

    const interestRate = rateAnchor[year] ?? meanRevertingNext(rng, currentInterest, market.interest);
    currentInterest = interestRate;

    const inflation = inflationAnchor[year] ?? meanRevertingNext(rng, currentInflation, market.inflation);
    currentInflation = inflation;
    inflationFactor *= 1 + inflation;

    let propertyGrowth = growthAnchor[year];
    if (propertyGrowth === undefined || Number.isNaN(propertyGrowth)) {
      const mean =
        city.propertyGrowthMean + market.propertyGrowth.inflationCorrelation * (inflation - market.inflation.longRunMean);
      propertyGrowth = clippedNormal(rng, mean, city.propertyGrowthSd, market.propertyGrowth.floor, market.propertyGrowth.ceiling);
    }
    propertyValue *= 1 + propertyGrowth;

    if (i > 0) {
      const rentGrowthMean = market.rentGrowth.alphaToInflation * inflation + city.rentGrowthExtraMean;
      weeklyRent *= 1 + clippedNormal(rng, rentGrowthMean, market.rentGrowth.sd, market.rentGrowth.floor, market.rentGrowth.ceiling);
    }

    const vacancyWeeks = clippedNormal(rng, market.vacancy.meanWeeks, market.vacancy.sdWeeks, 0, market.vacancy.maxWeeks);
    const grossRent = weeklyRent * Math.max(0, 52 - vacancyWeeks);

    let mortgagePayment = 0;
    let interestPaid = 0;
    let principalPaid = 0;
    if (i < loanTermYears) {
      mortgagePayment = annualPayment(balance, interestRate, yearsRemaining);
      interestPaid = balance * interestRate;
      principalPaid = Math.min(balance, Math.max(0, mortgagePayment - interestPaid));
      balance = Math.max(0, balance - principalPaid);
    }

    let maintenance = propertyValue * costs.maintenanceBaseRate;
    if (rng.random() < costs.maintenanceShockProbability) {
      maintenance += rng.uniform(costs.maintenanceShockMin, costs.maintenanceShockMax);
    }
    const landTax = scenario.landTaxEnabled
      ? city.landTaxStart * inflationFactor * (1 + city.landTaxGrowthExtra) ** i
      : 0;

    let depreciation = 0;
    if (scenario.depreciationEnabled) {
      depreciation += purchasePrice * scenario.buildingValueShare * scenario.capitalWorksRate;
      const plantYears = Math.max(1, Math.trunc(scenario.plantDepreciationYears));
      if (i < plantYears) depreciation += (purchasePrice * scenario.plantValueShare) / plantYears;
    }

    const opexCash =
      grossRent * costs.propertyManagementRate +
      (costs.councilRatesStart + costs.landlordInsuranceStart + costs.strataOrRepairsStart) * inflationFactor +
      maintenance +
      landTax;
    const taxableRental = grossRent - opexCash - interestPaid - depreciation;

    let taxRefund = 0;
    let rentalTax = 0;
    if (taxableRental < 0) {
      if (ngAllowed) taxRefund = -taxableRental * tax.marginalTaxRate;
      else totals.carriedLosses += -taxableRental;
    } else {
      const used = Math.min(totals.carriedLosses, taxableRental);
      totals.carriedLosses -= used;
      rentalTax = (taxableRental - used) * tax.marginalTaxRate;
    }

    const cashflow = grossRent + taxRefund - rentalTax - mortgagePayment - opexCash;
    cashflows.push(cashflow);

    totals.rent += grossRent;
    totals.mortgage += mortgagePayment;
    totals.interest += interestPaid;
    totals.principal += principalPaid;
    totals.opex += opexCash;
    totals.landTax += landTax;
    totals.depreciation += depreciation;
    totals.taxRefunds += taxRefund;
    totals.rentalTax += rentalTax;

    years.push({
      year,
      propertyValue,
      propertyGrowth,
      interestRate,
      inflation,
      weeklyRent,
      grossRent,
      loanBalance: balance,
      mortgagePayment,
      interestPaid,
      principalPaid,
      opexCash,
      landTax,
      depreciation,
      taxableRental,
      negativeGearingRefund: taxRefund,
      rentalIncomeTax: rentalTax,
      cashflowBeforeSale: cashflow,
      cumulativeInflationFactor: inflationFactor,
    });
  }

  const salePrice = propertyValue;
  const sellingCost = salePrice * scenario.sellingCostRate;
  const cgtBeforeOffset = cgtTax(policyMode, salePrice, purchasePrice, inflationFactor, tax);
  // Quarantined losses reduce the taxable gain, so their tax value is losses × the CGT rate:
  // max(0, (gain − losses) × rate) === max(0, gain × rate − losses × rate).
  const cgtPayable =
    policyMode === 'proposed'
      ? Math.max(0, cgtBeforeOffset - totals.carriedLosses * tax.proposedMinCgtRate)
      : cgtBeforeOffset;
  const netSaleProceeds = salePrice - sellingCost - balance - cgtPayable;
  cashflows[cashflows.length - 1] += netSaleProceeds;

  const preSaleCashflow = cashflows.slice(1).reduce((s, v) => s + v, 0) - netSaleProceeds;
  const nominalProfit = cashflows.reduce((s, v) => s + v, 0);
  const realProfit = nominalProfit / inflationFactor;

  return {
    result: {
      salePrice,
      deposit,
      buyCost,
      totalRentReceived: totals.rent,
      totalMortgagePayments: totals.mortgage,
      totalInterestPaid: totals.interest,
      totalOpexCash: totals.opex,
      totalLandTax: totals.landTax,
      totalDepreciationDeductions: totals.depreciation,
      totalNegativeGearingRefunds: totals.taxRefunds,
      totalRentalIncomeTax: totals.rentalTax,
      carriedForwardLossesEnd: totals.carriedLosses,
      sellingCost,
      cgtTaxPayable: cgtPayable,
      netSaleProceeds,
      totalCashContributed: deposit + buyCost - preSaleCashflow,
      nominalProfitAfterTax: nominalProfit,
      realProfitAfterTax: realProfit,
      irr: irr(cashflows),
      cumulativeInflationFactor: inflationFactor,
    },
    years,
  };
};
