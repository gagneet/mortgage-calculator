// Optional React UI for the property Monte Carlo module. Depends only on react, recharts and this folder.
import React, { useState } from 'react';
import { Area, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CITY_ASSUMPTIONS, DEFAULT_CONFIG, HISTORICAL_ANCHORS, POLICY_MODES } from './defaults';
import { runMonteCarlo } from './simulate';

const VALUE_COLOR = '#2563eb';
const LOAN_COLOR = '#ea580c';

const aud = (value) =>
  Number.isFinite(value)
    ? new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD', maximumFractionDigits: 0 }).format(value)
    : '—';
const pct = (value, digits = 1) => (Number.isFinite(value) ? `${(value * 100).toFixed(digits)}%` : '—');

const POLICY_LABELS = {
  current: 'Current tax rules',
  proposed: 'Proposed: established home',
  proposed_new_build: 'Proposed: new build',
};

const SUMMARY_ROWS = [
  ['Sale price', 'salePrice', aud],
  ['Rent received', 'totalRentReceived', aud],
  ['Interest paid', 'totalInterestPaid', aud],
  ['Negative gearing refunds', 'totalNegativeGearingRefunds', aud],
  ['Tax on rental income', 'totalRentalIncomeTax', aud],
  ['CGT payable', 'cgtTaxPayable', aud],
  ['Cash you contribute', 'totalCashContributed', aud],
  ['Real profit after tax', 'realProfitAfterTax', aud],
  ['IRR', 'irr', pct],
];

const fieldClass =
  'mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 shadow-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100';

/**
 * @param {object} props
 * @param {object} props.scenario     scenario fields the host already knows (purchasePrice, lvr, loanTermYears, stampDutyRate, city…)
 * @param {number} [props.interestRate] host's current loan rate (decimal); seeds the simulated rate path
 * @param {object} [props.ownershipCosts] { councilRates, strataLevies } per year; strata levies replace the generic repairs allowance
 */
const MonteCarloPanel = ({ scenario: hostScenario = {}, interestRate, ownershipCosts = {} }) => {
  const [inputs, setInputs] = useState({
    city: hostScenario.city ?? 'Australia',
    weeklyRentStart: hostScenario.weeklyRentStart ?? 650,
    holdingYears: hostScenario.holdingYears ?? 20,
    policyMode: hostScenario.policyMode ?? 'current',
    marginalTaxRate: 0.47,
    runs: 2000,
  });
  const [run, setRun] = useState(null);
  const hostKey = JSON.stringify({ hostScenario, interestRate, ownershipCosts });
  // Results from a different host scenario are stale: hide them rather than show mismatched numbers.
  const output = run?.hostKey === hostKey ? run.output : null;
  const [error, setError] = useState('');

  const update = (field, numeric) => (event) => {
    const value = numeric ? Number(event.target.value) : event.target.value;
    setInputs((current) => ({ ...current, [field]: value }));
  };

  const handleRun = (event) => {
    event.preventDefault();
    const purchaseYear = hostScenario.purchaseYear ?? new Date().getFullYear();
    const config = {
      ...DEFAULT_CONFIG,
      market: {
        ...DEFAULT_CONFIG.market,
        interest: { ...DEFAULT_CONFIG.market.interest, ...(interestRate ? { currentRate: interestRate } : {}) },
        costs: {
          ...DEFAULT_CONFIG.market.costs,
          ...(ownershipCosts.councilRates > 0 ? { councilRatesStart: ownershipCosts.councilRates } : {}),
          ...(ownershipCosts.strataLevies > 0 ? { strataOrRepairsStart: ownershipCosts.strataLevies } : {}),
        },
      },
      tax: { ...DEFAULT_CONFIG.tax, marginalTaxRate: inputs.marginalTaxRate },
    };
    const anchors = interestRate
      ? { ...HISTORICAL_ANCHORS, interestRate: { ...HISTORICAL_ANCHORS.interestRate, [purchaseYear]: interestRate } }
      : HISTORICAL_ANCHORS;

    try {
      setRun({
        hostKey,
        output: runMonteCarlo({
          scenario: {
            ...hostScenario,
            purchaseYear,
            city: inputs.city,
            weeklyRentStart: inputs.weeklyRentStart,
            holdingYears: inputs.holdingYears,
            policyMode: inputs.policyMode,
            isNewBuild: inputs.policyMode === 'proposed_new_build',
            depreciationEnabled: inputs.policyMode === 'proposed_new_build',
          },
          runs: inputs.runs,
          config,
          anchors,
        }),
      });
      setError('');
    } catch (err) {
      setRun(null);
      setError(err.message);
    }
  };

  const chartData = output?.yearly.map((row) => ({
    year: row.year,
    valueBand: [row.propertyValue.p10, row.propertyValue.p90],
    valueMedian: row.propertyValue.p50,
    loanMedian: row.loanBalance.p50,
  }));

  return (
    <section className="mt-6 rounded-3xl bg-white p-6 shadow-lg shadow-slate-200/70 sm:p-8" aria-labelledby="monte-carlo-title">
      <div className="flex flex-col gap-2 border-b border-slate-100 pb-6">
        <h2 id="monte-carlo-title" className="text-2xl font-semibold">
          Investment property Monte Carlo
        </h2>
        <p className="text-sm leading-6 text-slate-600">
          Simulates thousands of possible futures for rates, inflation, growth, rent, vacancy and costs, using the purchase
          price, LVR, loan term, stamp duty and rate from the calculator above.
        </p>
      </div>

      <form className="mt-6 grid gap-5 md:grid-cols-3" onSubmit={handleRun}>
        <div>
          <label className="block text-sm font-medium text-slate-700" htmlFor="mc-city">
            Market
          </label>
          <select id="mc-city" className={fieldClass} value={inputs.city} onChange={update('city')}>
            {Object.keys(CITY_ASSUMPTIONS).map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700" htmlFor="mc-rent">
            Starting weekly rent (AUD)
          </label>
          <input id="mc-rent" className={fieldClass} type="number" min="0" value={inputs.weeklyRentStart} onChange={update('weeklyRentStart', true)} />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700" htmlFor="mc-years">
            Holding period (years)
          </label>
          <input id="mc-years" className={fieldClass} type="number" min="1" max="40" step="1" value={inputs.holdingYears} onChange={update('holdingYears', true)} />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700" htmlFor="mc-policy">
            Tax policy
          </label>
          <select id="mc-policy" className={fieldClass} value={inputs.policyMode} onChange={update('policyMode')}>
            {POLICY_MODES.map((mode) => (
              <option key={mode} value={mode}>
                {POLICY_LABELS[mode]}
              </option>
            ))}
          </select>
          <p className="mt-2 text-xs text-slate-500">
            Current: negative gearing and a 50% CGT discount. Proposed: a hypothetical regime with indexed gains taxed at 30%
            and negative gearing only for new builds.
          </p>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700" htmlFor="mc-tax">
            Marginal tax rate
          </label>
          <select id="mc-tax" aria-describedby="mc-tax-hint" className={fieldClass} value={inputs.marginalTaxRate} onChange={update('marginalTaxRate', true)}>
            {[0.17, 0.32, 0.39, 0.47].map((rate) => (
              <option key={rate} value={rate}>
                {pct(rate, 0)}
              </option>
            ))}
          </select>
          <p className="mt-2 text-xs text-slate-500" id="mc-tax-hint">
            Including the 2% Medicare levy.
          </p>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700" htmlFor="mc-runs">
            Simulations
          </label>
          <select id="mc-runs" className={fieldClass} value={inputs.runs} onChange={update('runs', true)}>
            {[500, 2000, 10000].map((runs) => (
              <option key={runs} value={runs}>
                {runs.toLocaleString('en-AU')}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-3">
          <button type="submit" className="rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-700">
            Run simulation
          </button>
        </div>
      </form>

      {error && (
        <p role="alert" className="mt-4 text-sm text-red-700">
          {error}
        </p>
      )}

      {output && (
        <div className="mt-8 space-y-8">
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ['Middle-outcome IRR (annual return)', pct(output.summary.irr.p50)],
              ['Middle-outcome real profit after tax', aud(output.summary.realProfitAfterTax.p50)],
              ['Chance of a real loss', pct(output.summary.probRealLoss)],
              ['Middle-outcome cash you contribute', aud(output.summary.totalCashContributed.p50)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <dt className="text-sm text-slate-600">{label}</dt>
                <dd className="mt-1 text-2xl font-semibold text-slate-900">{value}</dd>
              </div>
            ))}
          </dl>

          <div>
            <h3 className="text-lg font-semibold">Property value and loan balance</h3>
            <p className="mt-1 text-sm text-slate-600">
              8 in 10 simulated outcomes for the property's value fall inside the shaded band. The solid lines are the middle
              outcomes. The band reflects the model's growth and volatility assumptions; real outcomes can fall outside it.
            </p>
            <div className="mt-4 h-80">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData}>
                  <CartesianGrid stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="year" stroke="#64748b" />
                  <YAxis stroke="#64748b" tickFormatter={(value) => `${Math.round(value / 1000)}k`} />
                  <Tooltip
                    formatter={(value) => (Array.isArray(value) ? `${aud(value[0])} – ${aud(value[1])}` : aud(value))}
                  />
                  <Legend />
                  <Area dataKey="valueBand" name="Property value (8 in 10 outcomes)" fill={VALUE_COLOR} fillOpacity={0.15} stroke="none" />
                  <Line dataKey="valueMedian" name="Property value (middle outcome)" stroke={VALUE_COLOR} strokeWidth={2} dot={false} />
                  <Line dataKey="loanMedian" name="Loan balance (middle outcome)" stroke={LOAN_COLOR} strokeWidth={2} dot={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="pb-2 text-left text-lg font-semibold text-slate-900">
                Outcomes over {output.scenario.holdingYears} years ({output.runs.toLocaleString('en-AU')} simulations)
              </caption>
              <thead className="text-slate-500">
                <tr>
                  <th scope="col" className="py-2 font-medium">Measure</th>
                  <th scope="col" className="py-2 text-right font-medium">1 in 10 chance below</th>
                  <th scope="col" className="py-2 text-right font-medium">Middle outcome</th>
                  <th scope="col" className="py-2 text-right font-medium">1 in 10 chance above</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {SUMMARY_ROWS.map(([label, key, format]) => (
                  <tr key={key}>
                    <th scope="row" className="py-2 font-normal text-slate-700">{label}</th>
                    <td className="py-2 text-right tabular-nums">{format(output.summary[key].p10)}</td>
                    <td className="py-2 text-right tabular-nums">{format(output.summary[key].p50)}</td>
                    <td className="py-2 text-right tabular-nums">{format(output.summary[key].p90)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {output.alternatives.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <caption className="pb-2 text-left text-lg font-semibold text-slate-900">
                  Same cash invested elsewhere (real, after-tax value at sale)
                </caption>
                <thead className="text-slate-500">
                  <tr>
                    <th scope="col" className="py-2 font-medium">Alternative</th>
                    <th scope="col" className="py-2 text-right font-medium">1 in 10 chance below</th>
                    <th scope="col" className="py-2 text-right font-medium">Middle outcome</th>
                    <th scope="col" className="py-2 text-right font-medium">1 in 10 chance above</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {output.alternatives.map(({ asset, realAfterTaxValue }) => (
                    <tr key={asset}>
                      <th scope="row" className="py-2 font-normal text-slate-700">{asset.replaceAll('_', ' ')}</th>
                      <td className="py-2 text-right tabular-nums">{aud(realAfterTaxValue.p10)}</td>
                      <td className="py-2 text-right tabular-nums">{aud(realAfterTaxValue.p50)}</td>
                      <td className="py-2 text-right tabular-nums">{aud(realAfterTaxValue.p90)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <p className="text-xs leading-5 text-slate-500">
            Market history and assumptions are placeholder data, to be replaced with RBA, ABS and CoreLogic series. The
            "proposed" policy modes model a hypothetical change to negative gearing and CGT, not current law.
          </p>
        </div>
      )}
    </section>
  );
};

export default MonteCarloPanel;
