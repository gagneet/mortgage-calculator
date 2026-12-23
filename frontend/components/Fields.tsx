// @featuretrace:property-analysis — the slider, text box and dropdown controls
// Layer: frontend
// Data flow: typed dollars or percent -> onChange() -> cents or percent
// Related: frontend/components/InputPanel.tsx
"use client";

import { useId, useState, type ReactNode } from "react";

interface NumberFieldProps {
  label: string;
  /** Stored value: cents when `cents` is set, otherwise the number shown. */
  value: number;
  onChange: (value: number) => void;
  /** Slider range and step, in the units shown (dollars, percent, weeks). */
  min?: number;
  max: number;
  step: number;
  /** Largest value the text box accepts. Defaults to the slider's maximum. */
  limit?: number;
  cents?: boolean;
  suffix?: string;
  hint?: ReactNode;
  slider?: boolean;
}

/** A text box for exact amounts, paired with a slider for quick ones. */
export function NumberField({
  label,
  value,
  onChange,
  min = 0,
  max,
  step,
  limit = max,
  cents = false,
  suffix,
  hint,
  slider = true,
}: NumberFieldProps) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const scale = cents ? 100 : 1;
  const shown = value / scale;

  const parse = (text: string): number | null => {
    const clean = text.replace(/[$,%\s]/g, "");
    if (!/^-?(\d+\.?\d{0,2}|\.\d{1,2})$/.test(clean)) return null;
    const number = Number(clean);
    return number >= min && number <= limit ? number : null;
  };
  const invalid = draft !== null && parse(draft) === null;

  const text =
    draft ??
    shown.toLocaleString("en-AU", {
      minimumFractionDigits: cents && value % 100 !== 0 ? 2 : 0,
      maximumFractionDigits: 2,
    });

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-[0.9375rem] leading-snug">
          {label}
        </label>
        <span className="field-box w-36 shrink-0" data-invalid={invalid || undefined}>
          {cents && <span aria-hidden>$</span>}
          <input
            id={id}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            className="w-full min-w-0 bg-transparent text-right outline-none"
            value={text}
            aria-invalid={invalid}
            aria-describedby={hint || invalid ? `${id}-hint` : undefined}
            onFocus={(event) => event.target.select()}
            onChange={(event) => {
              setDraft(event.target.value);
              const number = parse(event.target.value);
              if (number !== null) onChange(Math.round(number * scale * 100) / 100);
            }}
            onBlur={() => setDraft(null)}
          />
          {suffix && <span aria-hidden>{suffix}</span>}
        </span>
      </div>
      {slider && (
        <input
          type="range"
          aria-label={`${label} slider`}
          min={min}
          max={max}
          step={step}
          value={Math.min(max, Math.max(min, shown))}
          onChange={(event) => {
            setDraft(null);
            onChange(Math.round(Number(event.target.value) * scale * 100) / 100);
          }}
        />
      )}
      {(invalid || hint) && (
        <p id={`${id}-hint`} className="text-sm text-mist" role={invalid ? "alert" : undefined}>
          {invalid
            ? `Enter a number from ${min.toLocaleString("en-AU")} to ${limit.toLocaleString("en-AU")}.`
            : hint}
        </p>
      )}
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
        <p id={`${id}-hint`} className="text-sm text-mist">
          {hint}
        </p>
      )}
    </div>
  );
}
