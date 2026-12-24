// @featuretrace:property-analysis — name, save, open, export and import properties
// Layer: frontend
// Data flow: ScenarioBar -> page -> scenarios.save()
// Related: frontend/lib/scenarios.ts, frontend/app/page.tsx
"use client";

import { useRef, useState } from "react";
import { download } from "@/lib/export";
import type { Scenario } from "@/lib/scenarios";

interface Props {
  scenarios: Scenario[];
  current: Scenario;
  status: string;
  onOpen: (id: string) => void;
  onRename: (name: string) => void;
  onNew: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onReset: () => void;
  /** Reads a file's text. Returns a message when it can't. */
  onImport: (text: string) => string | null;
  /** The property just deleted, which can still be brought back. */
  deleted: Scenario | null;
  onUndo: () => void;
}

/** The property being edited, and everything that can be done with saved ones. */
export default function ScenarioBar({ scenarios, current, status, onOpen, onRename, onNew, onDuplicate, onDelete, onReset, onImport, deleted, onUndo }: Props) {
  const [problem, setProblem] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  return (
    <div className="mb-5 space-y-2">
      <div className="flex items-center gap-2">
        <input aria-label="Name of this property" className="field-box w-full min-w-0 font-semibold" maxLength={80} value={current.name}
          onChange={(event) => onRename(event.target.value)} />
        <details className="relative">
          <summary className="action flex list-none items-center">Menu</summary>
          <div onClick={(event) => { setProblem(null); event.currentTarget.closest("details")!.open = false; }}
            className="absolute right-0 z-10 mt-1 flex w-56 flex-col rounded bg-white p-1 text-ink shadow-lg [&>button]:min-h-10 [&>button]:cursor-pointer [&>button]:px-3 [&>button]:text-left [&>button:hover]:bg-surface">
            <button type="button" onClick={onNew}>New property</button>
            <button type="button" onClick={onDuplicate}>Duplicate</button>
            <button type="button" onClick={() => download(`${current.name.replace(/[^\w -]+/g, "").trim() || "property"}.json`, JSON.stringify(current, null, 2), "application/json")}>Export to a file</button>
            <button type="button" onClick={() => file.current?.click()}>Import a file</button>
            <button type="button" onClick={() => setAsking(true)}>Start again</button>
            <button type="button" onClick={onDelete}>Delete</button>
          </div>
        </details>
      </div>
      {scenarios.length > 1 && (
        <select aria-label="Open a saved property" className="field-box w-full" value={current.id} onChange={(event) => onOpen(event.target.value)}>
          {scenarios.map((each) => <option key={each.id} value={each.id}>{each.name}</option>)}
        </select>
      )}
      <p className="hint" role="status">{status}</p>
      {asking && (
        <p className="text-sm">
          Put every amount back to the typical one?{" "}
          <button type="button" className="text-button mr-3" onClick={() => { setAsking(false); onReset(); }}>Start again</button>
          <button type="button" className="text-button" onClick={() => setAsking(false)}>Keep my amounts</button>
        </p>
      )}
      {deleted && (
        <p className="text-sm">
          Deleted {deleted.name}. <button type="button" className="text-button" onClick={onUndo}>Undo</button>
        </p>
      )}
      {problem && <p role="alert" className="border-l-4 border-[#ff9c8c] bg-white/10 px-3 py-2 text-sm">{problem}</p>}
      <input ref={file} type="file" accept="application/json,.json" className="hidden" aria-label="Import a property file"
        onChange={async (event) => {
          const picked = event.target.files?.[0];
          event.target.value = "";
          if (picked) setProblem(onImport(await picked.text()));
        }} />
    </div>
  );
}
