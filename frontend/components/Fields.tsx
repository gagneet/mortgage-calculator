// @featuretrace:property-analysis — the text box, slider, dropdown, date and editable table controls
// Layer: frontend
// Data flow: typed dollars, percent or date -> onChange() -> cents, percent or ISO date
// Related: frontend/components/InputPanel.tsx, frontend/lib/paste.ts
"use client";

import { useId, useState, type ReactNode } from "react";
import { parseNumber } from "@/lib/paste";

interface BoxProps {
  id?: string;
  /** Read out when there is no visible label beside the box. */
  label?: string;
  /** Stored value: cents when `cents` is set, otherwise the number shown. */
  value: number;
  onChange: (value: number) => void;
  min?: number;
  /** Largest value the box accepts, in the units shown. */
  limit: number;
  cents?: boolean;
  suffix?: string;
  decimals?: number;
  describedBy?: string;
  onInvalid?: (invalid: boolean) => void;
  className?: string;
}

/** An exact amount: a text box that accepts pasted text such as "$500,000.50" and stores cents or a number. */
export function NumberBox({
  id, label, value, onChange, min = 0, limit, cents = false, suffix, decimals = 2, describedBy, onInvalid, className = "w-36",
}: BoxProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const scale = cents ? 100 : 1;
  const parse = (text: string): number | null => {
    const number = parseNumber(text, decimals);
    return number !== null && number >= min && number <= limit ? number : null;
  };
  const invalid = draft !== null && parse(draft) === null;
  const text =
    draft ??
    (value / scale).toLocaleString("en-AU", {
      minimumFractionDigits: cents && value % 100 !== 0 ? 2 : 0,
      maximumFractionDigits: decimals,
    });

  return (
    <span className={`field-box shrink-0 ${className}`} data-invalid={invalid || undefined}>
      {cents && <span aria-hidden>$</span>}
      <input
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        aria-label={label}
        className="w-full min-w-0 bg-transparent text-right outline-none"
        value={text}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        title={invalid ? range(min, limit, cents, suffix) : undefined}
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          setDraft(event.target.value);
          const number = parse(event.target.value);
          onInvalid?.(number === null);
          if (number !== null) onChange(cents ? Math.round(number * 100) : number);
        }}
        onBlur={() => {
          setDraft(null);
          onInvalid?.(false);
        }}
      />
      {suffix && <span aria-hidden>{suffix}</span>}
    </span>
  );
}

/** What a box accepts, in words. */
function range(min: number, limit: number, cents: boolean, suffix = "") {
  const show = (n: number) => `${n < 0 ? "−" : ""}${cents ? "$" : ""}${Math.abs(n).toLocaleString("en-AU")}${suffix === "%" ? "%" : ""}`;
  return `Enter ${cents ? "an amount" : "a number"} from ${show(min)} to ${show(limit)}.`;
}

interface NumberFieldProps extends Omit<BoxProps, "id" | "describedBy" | "onInvalid" | "className" | "limit" | "label"> {
  label: string;
  /** Slider range and step, in the units shown. */
  max: number;
  step?: number;
  /** Largest value the text box accepts. Defaults to the slider's maximum. */
  limit?: number;
  hint?: ReactNode;
  slider?: boolean;
  /** The usual value. The field says "Typical" while it still has it, and offers it back after a change. */
  typical?: number;
}

/** A labelled amount. Rent, rates and growth also get a slider, because people explore those. */
export function NumberField({ label, max, step = 1, limit = max, hint, slider = false, typical, ...box }: NumberFieldProps) {
  const id = useId();
  const [invalid, setInvalid] = useState(false);
  const { value, onChange, min = 0, cents = false, suffix } = box;
  const scale = cents ? 100 : 1;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-[0.9375rem] leading-snug">
          {label}
          {typical === value && <span className="hint ml-2 whitespace-nowrap">Typical</span>}
        </label>
        <NumberBox {...box} id={id} limit={limit} onInvalid={setInvalid} describedBy={hint || invalid ? `${id}-hint` : undefined} />
      </div>
      {slider && (
        <input
          type="range"
          aria-label={`${label} slider`}
          min={min}
          max={max}
          step={step}
          value={Math.min(max, Math.max(min, value / scale))}
          onChange={(event) => onChange(Math.round(Number(event.target.value) * scale * 100) / 100)}
        />
      )}
      {(invalid || hint) && (
        <p id={`${id}-hint`} className="hint" role={invalid ? "alert" : undefined}>
          {invalid ? range(min, limit, cents, suffix) : hint}
        </p>
      )}
      {typical !== undefined && typical !== value && (
        <button type="button" className="text-button" onClick={() => onChange(typical)}>
          Use the typical {cents ? `$${(typical / 100).toLocaleString("en-AU")}` : `${typical.toLocaleString("en-AU")}${suffix ?? ""}`}
        </button>
      )}
    </div>
  );
}

/** A decimal rate shown as a percentage. */
export function RateField({ value, onChange, typical, ...rest }: Omit<NumberFieldProps, "cents" | "suffix">) {
  const shown = (rate: number) => Math.round(rate * 1e6) / 1e4;
  return (
    <NumberField {...rest} suffix="%" value={shown(value)} typical={typical === undefined ? undefined : shown(typical)}
      onChange={(rate) => onChange(Math.round(rate * 1e4) / 1e6)} />
  );
}

interface DateFieldProps {
  label: string;
  /** ISO date, or empty when the field is optional. */
  value: string;
  onChange: (value: string) => void;
  hint?: ReactNode;
  optional?: boolean;
  min?: string;
  max?: string;
}

const EARLIEST = "1980-01-01";
const LATEST = "2199-12-31";

/** A date box on its own, for tables. It passes on whole, valid dates only, and keeps a half-typed one. */
export function DateBox({
  id, label, value, onChange, optional = false, min = EARLIEST, max = LATEST, describedBy, className = "w-44",
}: Omit<DateFieldProps, "hint" | "label"> & { id?: string; label?: string; describedBy?: string; className?: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      id={id}
      type="date"
      aria-label={label}
      aria-describedby={describedBy}
      required={!optional}
      min={min}
      max={max}
      className={`field-box shrink-0 ${className}`}
      value={draft ?? value}
      onChange={(event) => {
        const next = event.target.value;
        const usable = event.target.validity.valid && (optional || next !== "");
        setDraft(usable ? null : next);
        if (usable) onChange(next);
      }}
      onBlur={() => setDraft(null)}
    />
  );
}

/** A labelled date. */
export function DateField({ label, hint, ...box }: DateFieldProps) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-[0.9375rem]">{label}</label>
        <DateBox {...box} id={id} describedBy={hint ? `${id}-hint` : undefined} />
      </div>
      {hint && <p id={`${id}-hint`} className="hint">{hint}</p>}
    </div>
  );
}

/** A group of fields that closes to a one-line summary. It opens to show an error from the server. */
export function Section({ title, summary, open = false, error, children }: {
  title: string; summary?: ReactNode; open?: boolean; error?: string | null; children: ReactNode;
}) {
  const [isOpen, setOpen] = useState(open);
  return (
    <details open={isOpen || Boolean(error)} onToggle={(event) => setOpen(event.currentTarget.open)} className="group border-t border-white/15 py-3">
      <summary className="cursor-pointer text-lg font-semibold">
        {title}
        {summary && <span className="hint block pl-4 font-normal group-open:hidden">{summary}</span>}
      </summary>
      <div className="space-y-5 pt-4">
        {error && <p role="alert" className="border-l-4 border-[#ff9c8c] bg-white/10 px-3 py-2">{error}</p>}
        {children}
      </div>
    </details>
  );
}

/** A yes or no choice. */
export function CheckField({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (on: boolean) => void; hint?: ReactNode }) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label className="flex min-h-11 items-center gap-3 text-[0.9375rem] leading-snug">
        <input type="checkbox" className="size-5 shrink-0 accent-wattle" checked={checked} aria-describedby={hint ? `${id}-hint` : undefined}
          onChange={(event) => onChange(event.target.checked)} />
        {label}
      </label>
      {hint && <p id={`${id}-hint`} className="hint">{hint}</p>}
    </div>
  );
}

interface EditableTableProps<Row> {
  caption: string;
  head: string[];
  rows: Row[];
  /** The controls for one row, one for each heading. */
  cells: (row: Row, index: number) => ReactNode[];
  /** Something wrong with a row, shown under it. */
  problem?: (row: Row, index: number) => string | null;
  note?: (row: Row, index: number) => ReactNode;
  /** Left out when the rows are fixed. */
  onRemove?: (index: number) => void;
  onAdd?: () => void;
  addLabel?: string;
  max?: number;
}

/** Rows the user can add, change and remove. Used for rates, lump sums, values, owners and statements. */
export function EditableTable<Row>({
  caption, head, rows, cells, problem, note, onRemove, onAdd, addLabel, max = 50,
}: EditableTableProps<Row>) {
  return (
    <div className="space-y-2">
      {rows.length > 0 && (
        <div className="relative overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="pb-1 text-left text-[0.9375rem]">{caption}</caption>
            <thead>
              <tr>
                {head.map((title) => <th key={title} scope="col" className="hint pr-1.5 text-left font-normal">{title}</th>)}
                <th><span className="sr-only">Remove</span></th>
              </tr>
            </thead>
            {rows.map((row, index) => {
              const wrong = problem?.(row, index);
              const extra = note?.(row, index);
              return (
                <tbody key={index} className={wrong ? "outline-2 outline-[#ff9c8c]" : undefined}>
                  <tr>
                    {cells(row, index).map((cell, column) => <td key={column} className="py-0.5 pr-1.5">{cell}</td>)}
                    <td className="text-right">
                      {onRemove && (
                        <button type="button" className="icon-button" aria-label={`Remove row ${index + 1} of ${caption.toLowerCase()}`} onClick={() => onRemove(index)}>
                          ×
                        </button>
                      )}
                    </td>
                  </tr>
                  {extra && <tr><td colSpan={head.length + 1} className="hint pb-1.5">{extra}</td></tr>}
                  {wrong && <tr><td colSpan={head.length + 1} className="hint pb-1.5" role="alert">{wrong}</td></tr>}
                </tbody>
              );
            })}
          </table>
        </div>
      )}
      {onAdd && rows.length < max && <button type="button" className="text-button" onClick={onAdd}>{addLabel}</button>}
    </div>
  );
}

interface SelectFieldProps<T extends string | number> {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  hint?: ReactNode;
}

/** A labelled dropdown that returns the typed option value, not its text. */
export function SelectField<T extends string | number>({ label, value, options, onChange, hint }: SelectFieldProps<T>) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-[0.9375rem] leading-snug">
          {label}
        </label>
        <select
          id={id}
          className="field-box max-w-[17rem]"
          value={value}
          aria-describedby={hint ? `${id}-hint` : undefined}
          onChange={(event) => {
            const picked = options.find((option) => String(option.value) === event.target.value);
            if (picked) onChange(picked.value);
          }}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      {hint && (
        <p id={`${id}-hint`} className="hint">
          {hint}
        </p>
      )}
    </div>
  );
}
