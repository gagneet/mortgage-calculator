// @featuretrace:property-analysis — the page: saved properties, inputs, recalculation and views
// Layer: frontend
// Data flow: InputPanel -> analyse() -> views; every edit -> scenarios.save()
// Related: frontend/components/InputPanel.tsx, frontend/components/views/Overview.tsx, frontend/lib/api.ts, frontend/lib/scenarios.ts
"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Fragment, Suspense, useEffect, useRef, useState } from "react";
import DataControls from "@/components/DataControls";
import InputPanel from "@/components/InputPanel";
import ScenarioBar from "@/components/ScenarioBar";
import CompareView from "@/components/views/CompareView";
import CostsView from "@/components/views/CostsView";
import LoanView from "@/components/views/LoanView";
import RealityView from "@/components/views/RealityView";
import Overview from "@/components/views/Overview";
import SellingView from "@/components/views/SellingView";
import TaxView from "@/components/views/TaxView";
import TrackView from "@/components/views/TrackView";
import WhatIfView from "@/components/views/WhatIfView";
import { analyse, ApiError, exportWorkbook, getOptions, type Analysis, type AnalysisRequest, type Options } from "@/lib/api";
import { newInputs, startingInputs } from "@/lib/defaults";
import { download } from "@/lib/export";
import { dollars } from "@/lib/format";
import { clearAll, KEY, load, newId, parseFile, restoreAll, save, store, stored, type Scenario } from "@/lib/scenarios";

const VIEWS = { reality: "Reality check", "what-if": "Pay it off sooner", overview: "Overview", costs: "Costs", loan: "Loan", tax: "Tax", selling: "Selling", track: "Track", compare: "Compare" } as const;
type View = keyof typeof VIEWS;
/** The two views that need no other inputs, so the long form stays closed until it's asked for. */
const SIMPLE: View[] = ["reality", "what-if"];
const LAST = "property-calculator.last";

const isAbort = (error: unknown) => error instanceof DOMException && error.name === "AbortError";
const asError = (error: unknown) => (error instanceof ApiError ? error : new ApiError("Something went wrong. Reload the page."));
const fresh = (options: Options, name: string): Scenario => ({ id: newId(), name, savedAt: new Date().toISOString(), version: 1, inputs: newInputs(options) });

function Calculator() {
  const [options, setOptions] = useState<Options | null>(null);
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [currentId, setCurrentId] = useState("");
  const [deleted, setDeleted] = useState<Scenario | null>(null);
  const [status, setStatus] = useState("");
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState<"inputs" | "results">("results");
  const [ownedYear, setOwnedYear] = useState<number | null>(null);
  const [taxYear, setTaxYear] = useState<number | null>(null);
  const [sellYear, setSellYear] = useState<number | null>(null);
  const [details, setDetails] = useState(false);
  // A new number rebuilds the input panel, so half-typed text from another property can't stay behind.
  const [form, setForm] = useState(0);
  const [refreshed, setRefreshed] = useState(0);
  // What the last reset removed, and the example that took its place.
  const [removed, setRemoved] = useState<{ scenarios: Scenario[]; currentId: string; kept: Record<string, string>; example: Scenario } | null>(null);
  const [resets, setResets] = useState(0);

  const asked = useSearchParams().get("view");
  const view: View = asked && asked in VIEWS ? (asked as View) : "reality";
  const current = scenarios.find((each) => each.id === currentId);
  const inputs = current?.inputs;

  useEffect(() => {
    const controller = new AbortController();
    getOptions(controller.signal)
      .then((loaded) => {
        const saved = load(startingInputs(loaded));
        const list = saved.length ? saved : [fresh(loaded, "My property")];
        const last = stored(LAST, "");
        setScenarios(list);
        setCurrentId(list.some((each) => each.id === last) ? last : list[0].id);
        setOptions(loaded);
      })
      .catch((reason) => {
        if (!isAbort(reason)) setError(new ApiError("Can't load the calculator. Reload the page to try again."));
      });
    return () => controller.abort();
  }, []);

  // Recalculate shortly after the last change, dropping any answer that is already out of date.
  useEffect(() => {
    if (!inputs) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setBusy(true);
      analyse(inputs, controller.signal)
        .then((result) => {
          setAnalysis(result);
          setError(null);
          setBusy(false);
        })
        .catch((reason) => {
          if (isAbort(reason)) return;
          setError(asError(reason));
          setBusy(false);
        });
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [inputs, refreshed]);

  // Save half a second after the last change, and at once when the page is left.
  useEffect(() => {
    if (!scenarios.length) return;
    let waiting = true;
    const write = () => {
      if (!waiting) return;
      waiting = false;
      const ok = save(scenarios) && store(LAST, currentId);
      setStatus(ok ? "Saved in this browser" : "This browser won't let the page save. Export a file to keep your amounts.");
    };
    const timer = setTimeout(write, 500);
    window.addEventListener("pagehide", write);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pagehide", write);
    };
  }, [scenarios, currentId]);

  // Another tab saved: take its list, so this tab's next save doesn't undo that one.
  useEffect(() => {
    if (!options) return;
    const sync = (event: StorageEvent) => {
      if (event.key !== KEY) return;
      const list = load(startingInputs(options));
      if (!list.length) return;
      setScenarios(list);
      setCurrentId((id) => (list.some((each) => each.id === id) ? id : list[0].id));
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [options]);

  // After choosing a view, move to its heading. Not on the first load.
  const shown = useRef(view);
  useEffect(() => {
    if (shown.current === view) return;
    shown.current = view;
    const heading = document.getElementById("view-heading");
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: "nearest" });
  }, [view]);

  const edit = (change: Partial<Scenario>) => {
    setDeleted(null);
    setScenarios((list) => list.map((each) => (each.id === currentId ? { ...each, ...change, savedAt: new Date().toISOString() } : each)));
  };
  const setInputs = (next: AnalysisRequest) => edit({ inputs: next });
  const open = (id: string) => {
    setCurrentId(id);
    setAnalysis(null); // the last property's figures mustn't show under this one
    setForm((n) => n + 1);
    setOwnedYear(null);
    setTaxYear(null);
    setSellYear(null);
  };
  const add = (...more: Scenario[]) => {
    setDeleted(null);
    setScenarios((list) => [...list, ...more]);
    open(more[0].id);
  };
  const refresh = async () => {
    setOptions(await getOptions());
    setRefreshed((n) => n + 1);
  };
  const reset = () => {
    if (!options) return;
    const example = fresh(options, "My property");
    setRemoved({ scenarios, currentId, kept: clearAll(), example });
    setDeleted(null);
    setScenarios([example]);
    open(example.id);
    setResets((n) => n + 1);
  };
  const undoReset = () => {
    if (!removed) return;
    restoreAll(removed.kept);
    // Anything entered since the reset stays. The untouched example goes.
    setScenarios([...removed.scenarios, ...scenarios.filter((each) => each.id !== removed.example.id || each.savedAt !== removed.example.savedAt)]);
    open(removed.currentId);
    setRemoved(null);
    setResets((n) => n + 1);
  };
  const remove = () => {
    if (!current || !options) return;
    const rest = scenarios.filter((each) => each.id !== current.id);
    const list = rest.length ? rest : [fresh(options, "My property")];
    setScenarios(list);
    open(list[0].id);
    setDeleted(current);
  };
  const copyWithDeposit = (percent: number) => {
    if (!current) return;
    const { loans, property } = current.inputs;
    const total = loans.reduce((sum, loan) => sum + loan.amount_cents, 0);
    const wanted = Math.round(property.price_cents * (1 - percent / 100));
    const next = loans.map((loan) => ({ ...loan, amount_cents: total ? Math.round((loan.amount_cents / total) * wanted) : 0 }));
    next[0].amount_cents += wanted - next.reduce((sum, loan) => sum + loan.amount_cents, 0);
    add({ ...current, id: newId(), name: `${current.name}, ${percent}% deposit`, inputs: { ...current.inputs, loans: next } });
  };

  const simple = SIMPLE.includes(view);
  const closed = simple && !details;
  const openDetails = () => { setDetails(true); setPanel("inputs"); };
  const now = analysis?.as_of;
  const years = analysis?.tax_years ?? [];
  const inRange = (year: number | null) => (year !== null && years.some((row) => row.tax_year === year) ? year : null);
  const whole = years.find((row) => row.months === 12 && row.tax_year >= now!.tax_year) ?? years[0];
  const reportYear = inRange(taxYear) ?? whole?.tax_year;
  const saleYear = inRange(sellYear) ?? inRange((now?.tax_year ?? 0) + 10) ?? years[years.length - 1]?.tax_year;
  const flow = analysis ? analysis.years[Math.min(ownedYear ?? analysis.as_of.loan_year, analysis.years.length) - 1].cash_flow_cents / 52 : 0;
  const shownFlow = simple && analysis ? analysis.reality.cash_cents / 52 : flow;

  return (
    <div className={closed ? undefined : "lg:grid lg:grid-cols-[26rem_minmax(0,1fr)]"}>
      <aside className={`bg-ocean px-5 pt-6 pb-28 text-white sm:px-8 lg:sticky lg:top-0 lg:h-dvh lg:overflow-y-auto lg:px-6 lg:pb-6 ${panel === "inputs" ? "" : "max-lg:hidden"} ${closed ? "lg:hidden" : ""}`}>
        <p className="mb-4 text-xl font-bold">Property investment calculator</p>
        {options && current && inputs ? (
          <>
            <ScenarioBar scenarios={scenarios} current={current} status={status} deleted={deleted}
              onOpen={open}
              onRename={(name) => edit({ name })}
              onNew={() => add(fresh(options, `Property ${scenarios.length + 1}`))}
              onDuplicate={() => add({ ...current, id: newId(), name: `${current.name} copy` })}
              onDelete={remove}
              onUndo={() => deleted && add(deleted)}
              onReset={() => { edit({ inputs: newInputs(options) }); setForm((n) => n + 1); }}
              onImport={(text) => {
                try {
                  add(...parseFile(text, startingInputs(options)));
                  return null;
                } catch (reason) {
                  return reason instanceof Error ? reason.message : "This file can't be read.";
                }
              }} />
            <InputPanel key={form} options={options} inputs={inputs} onChange={setInputs} analysis={analysis} error={error} />
          </>
        ) : (
          !error && <p>Loading…</p>
        )}
      </aside>

      <main id="results" aria-busy={busy} className={`min-w-0 ${closed ? "mx-auto max-w-6xl" : ""} px-5 pt-6 pb-28 sm:px-8 lg:px-12 lg:pb-16 ${panel === "results" ? "" : "max-lg:hidden"}`}>
        <nav aria-label="Views" className="mb-10 flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex flex-wrap gap-2">
            {SIMPLE.map((id) => (
              <Link key={id} href={id === "reality" ? "/" : `/?view=${id}`} scroll={false} className="action flex items-center font-semibold no-underline" aria-current={view === id ? "page" : undefined}>
                {VIEWS[id]}
              </Link>
            ))}
          </div>
          <div className="flex gap-x-4 max-sm:w-full max-sm:overflow-x-auto max-sm:whitespace-nowrap">
            {(Object.keys(VIEWS) as View[]).filter((id) => !SIMPLE.includes(id)).map((id) => (
              <Link key={id} href={`/?view=${id}`} scroll={false} className={`text-button flex items-center ${view === id ? "font-bold no-underline" : ""}`} aria-current={view === id ? "page" : undefined}>
                {VIEWS[id]}
              </Link>
            ))}
          </div>
          {simple && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 lg:ml-auto">
              {scenarios.length > 1 && (
                <select aria-label="Property" className="field-box max-w-56" value={currentId} onChange={(event) => open(event.target.value)}>
                  {scenarios.map((each) => <option key={each.id} value={each.id}>{each.name}</option>)}
                </select>
              )}
              <button type="button" className="text-button max-lg:hidden" aria-expanded={details} onClick={() => setDetails(!details)}>{details ? "Hide the details" : "All details"}</button>
            </div>
          )}
          {!simple && inputs && analysis && (
            <button type="button" className="text-button lg:ml-auto"
              onClick={() => exportWorkbook(inputs).then((file) => download(`${current?.name.replace(/[^\w -]+/g, "").trim() || "property"}.xlsx`, file)).catch((reason) => setError(asError(reason)))}>
              Download as Excel
            </button>
          )}
        </nav>
        {error && <p role="alert" className="mb-8 border-l-4 border-manor bg-white px-4 py-3">{error.message}{analysis && " The figures below are from before that change."}</p>}
        {analysis && inputs && reportYear !== undefined && saleYear !== undefined && (
          <Fragment key={resets}>
            {view === "reality" && options && <RealityView key={currentId} options={options} analysis={analysis} inputs={inputs} onChange={setInputs} onDetails={openDetails} />}
            {view === "overview" && <Overview analysis={analysis} inputs={inputs} year={ownedYear} onYear={setOwnedYear} />}
            {view === "costs" && <CostsView analysis={analysis} inputs={inputs} onChange={setInputs} year={reportYear} onYear={setTaxYear} />}
            {view === "loan" && <LoanView analysis={analysis} inputs={inputs} />}
            {view === "what-if" && <WhatIfView key={currentId} analysis={analysis} inputs={inputs} />}
            {view === "tax" && <TaxView analysis={analysis} inputs={inputs} year={reportYear} onYear={setTaxYear} />}
            {view === "selling" && <SellingView analysis={analysis} year={saleYear} onYear={setSellYear} />}
            {view === "track" && <TrackView key={currentId} inputs={inputs} onChange={setInputs} />}
            {view === "compare" && <CompareView key={currentId} scenarios={scenarios} analysis={analysis} inputs={inputs} onDuplicateDeposit={copyWithDeposit} />}
          </Fragment>
        )}
        {options && scenarios.length > 0 && <DataControls scenarios={scenarios} onRefresh={refresh} onReset={reset} onUndo={removed && undoReset} />}
      </main>

      <div className="no-print fixed inset-x-0 bottom-0 z-20 flex items-center gap-2 bg-wattle px-5 py-2 text-ink lg:hidden">
        <button type="button" className="action" aria-pressed={panel === "inputs"} onClick={openDetails}>{simple ? "All details" : "Inputs"}</button>
        <button type="button" className="action" aria-pressed={panel === "results"} onClick={() => setPanel("results")}>Results</button>
        {analysis && <span className="ml-auto text-right font-semibold">{dollars(Math.abs(shownFlow))} a week {shownFlow < 0 ? "out" : "in"}</span>}
      </div>
    </div>
  );
}

/** The calculator. The view is read from the address, which a static page can only do inside Suspense. */
export default function Home() {
  return (
    <Suspense fallback={<p className="p-8">Loading…</p>}>
      <Calculator />
    </Suspense>
  );
}
