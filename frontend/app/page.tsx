// @featuretrace:property-analysis — the page: inputs, recalculation and results
// Layer: frontend
// Data flow: InputPanel -> analyse() -> Results
// Related: frontend/components/InputPanel.tsx, frontend/components/Results.tsx, frontend/lib/api.ts
"use client";

import { useEffect, useState } from "react";
import InputPanel from "@/components/InputPanel";
import Results from "@/components/Results";
import { analyse, getOptions, type Analysis, type AnalysisRequest, type Options } from "@/lib/api";
import { dollars } from "@/lib/format";

function startingInputs(options: Options): AnalysisRequest {
  const now = new Date();
  const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
  return {
    property: { dwelling: "apartment", state: "ACT", price_cents: 57_490_000, land_value_cents: null, growth_rate: 0.03 },
    loan: {
      amount_cents: 46_000_000,
      annual_rate: 0.065,
      term_months: 360,
      start_date: today,
      fees_cents: 18_400, // ACT mortgage registration
      lmi_cents: 0,
      bank_fee_monthly_cents: 1_000,
      extra_monthly_cents: 0,
      rate_changes: [],
    },
    income: { weekly_rent_cents: 55_000, vacancy_weeks: 2, management_rate: 0.07, growth_rate: 0.03 },
    annual_costs: options.dwellings.find((d) => d.id === "apartment")!.annual_costs,
    land_tax: { applies: true, annual_cents: null },
    cost_growth_rate: 0.03,
    purchase: {
      stamp_duty_cents: null,
      legal_cents: 180_000,
      inspection_cents: 60_000,
      registration_cents: 49_600, // ACT title transfer
      furnishings_cents: 0,
      rebate_cents: 0,
      contract_date: today,
      new_build: false,
    },
    tax: {
      other_income_cents: 10_000_000,
      construction_cost_cents: 0,
      building_age_years: 0,
      fixtures_cents: 0,
      asset_life_years: 10,
      diminishing: true,
    },
    sale: { selling_rate: 0.025, selling_fixed_cents: 300_000, inflation_rate: 0.025, savings_rate: 0.04 },
  };
}

const isAbort = (error: unknown) => error instanceof DOMException && error.name === "AbortError";
const message = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong. Reload the page.");

/** The calculator: loads the choices, then recalculates shortly after each edit. */
export default function Home() {
  const [options, setOptions] = useState<Options | null>(null);
  const [inputs, setInputs] = useState<AnalysisRequest | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getOptions(controller.signal)
      .then((loaded) => {
        setOptions(loaded);
        setInputs(startingInputs(loaded));
      })
      .catch((reason) => {
        if (!isAbort(reason)) setError("Can't load the calculator. Reload the page to try again.");
      });
    return () => controller.abort();
  }, []);

  // Recalculate shortly after the last change, dropping any answer that is already out of date.
  useEffect(() => {
    if (!inputs) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      analyse(inputs, controller.signal)
        .then((result) => {
          setAnalysis(result);
          setError(null);
        })
        .catch((reason) => {
          if (!isAbort(reason)) setError(message(reason));
        });
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [inputs]);

  const flow = analysis ? analysis.years[0].cash_flow_cents / 52 : 0;

  return (
    <div className="lg:grid lg:grid-cols-[25rem_minmax(0,1fr)]">
      <aside className="bg-ocean px-5 py-6 text-white sm:px-8 lg:sticky lg:top-0 lg:h-dvh lg:overflow-y-auto lg:px-6">
        <p className="mb-6 text-xl font-bold">Property investment calculator</p>
        {options && inputs ? (
          <InputPanel
            options={options}
            inputs={inputs}
            onChange={setInputs}
            landTaxEstimateCents={analysis?.land_tax_estimate_cents}
            dutyEstimateCents={analysis?.stamp_duty_estimate_cents}
          />
        ) : (
          !error && <p>Loading…</p>
        )}
      </aside>

      <main id="results" className="px-5 pt-10 pb-28 sm:px-8 lg:px-12 lg:pb-16">
        {error && (
          <p role="alert" className="mb-8 border-l-4 border-manor bg-white px-4 py-3">
            {error}
          </p>
        )}
        {analysis && inputs && (
          <Results analysis={analysis} dwelling={inputs.property.dwelling} newBuild={inputs.purchase.new_build} />
        )}
      </main>

      {analysis && (
        <a href="#results" className="fixed inset-x-0 bottom-0 flex justify-between bg-wattle px-5 py-3 font-semibold text-ink lg:hidden">
          <span>
            {dollars(Math.abs(flow))} a week {flow < 0 ? "out" : "in"}
          </span>
          <span className="underline">See the breakdown</span>
        </a>
      )}
    </div>
  );
}
