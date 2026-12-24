// @featuretrace:property-analysis — refresh the published figures, or put the whole calculator back to its defaults
// Layer: frontend
// Data flow: DataControls -> page -> getOptions(), scenarios.save()
// Related: frontend/app/page.tsx, frontend/lib/scenarios.ts
"use client";

import { useState } from "react";
import { download } from "@/lib/export";
import type { Scenario } from "@/lib/scenarios";

interface Props {
  scenarios: Scenario[];
  /** Loads the latest rules and rates and works everything out again. Rejects when it can't. */
  onRefresh: () => Promise<void>;
  onReset: () => void;
  /** Brings back what the last reset removed. Null when there is nothing to bring back. */
  onUndo: (() => void) | null;
}

/** At the foot of every view. Refresh keeps every amount. Reset removes them, so it asks first. */
export default function DataControls({ scenarios, onRefresh, onReset, onUndo }: Props) {
  const [asking, setAsking] = useState(false);
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState("");
  const count = scenarios.length === 1 ? `“${scenarios[0].name}”` : `your ${scenarios.length} saved properties`;

  const refresh = async () => {
    setWorking(true);
    try {
      await onRefresh();
      setMessage(`Refreshed at ${new Date().toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" })}. Your amounts haven’t changed.`);
    } catch {
      setMessage("Couldn’t refresh. Check your connection and try again.");
    } finally {
      setWorking(false);
    }
  };

  return (
    <footer className="no-print mt-16 max-w-[70ch] space-y-3 border-t border-mist pt-5">
      <div className="flex flex-wrap gap-2">
        <button type="button" className="action" disabled={working} onClick={refresh}>{working ? "Refreshing…" : "Refresh the figures"}</button>
        <button type="button" className="action" aria-expanded={asking} onClick={() => { setAsking(!asking); setMessage(""); }}>Reset to defaults</button>
      </div>
      {asking && (
        <div role="group" aria-label="Confirm the reset" className="space-y-3 border-l-4 border-manor bg-white px-4 py-3">
          <p>This removes {count} from this browser, with any refinance offers and deposit plan, and starts again with the example property. The backup holds the properties.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="action" onClick={() => download("property-calculator-backup.json", JSON.stringify(scenarios, null, 2), "application/json")}>Download a backup</button>
            <button type="button" className="action" onClick={() => { setAsking(false); onReset(); setMessage("Everything is back to the defaults."); }}>Remove and reset</button>
            <button type="button" className="action" onClick={() => setAsking(false)}>Keep my amounts</button>
          </div>
        </div>
      )}
      <p role="status" className="text-slate">
        {message}
        {onUndo && <> <button type="button" className="text-button" onClick={() => { onUndo(); setMessage("Your properties are back."); }}>Undo the reset</button></>}
      </p>
    </footer>
  );
}
