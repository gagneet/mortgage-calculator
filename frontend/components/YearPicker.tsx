// @featuretrace:property-analysis — choose a year, with previous and next
// Layer: frontend
// Data flow: YearPicker -> onChange() -> Overview, CostsView, TaxView, SellingView
// Related: frontend/app/page.tsx
import { useId } from "react";

interface Props {
  label: string;
  value: number;
  years: { value: number; label: string }[];
  onChange: (value: number) => void;
}

/** One year chooser for every report. */
export default function YearPicker({ label, value, years, onChange }: Props) {
  const id = useId();
  const at = years.findIndex((year) => year.value === value);
  return (
    <div className="no-print flex flex-wrap items-center gap-2">
      <label htmlFor={id}>{label}</label>
      <button type="button" className="action" aria-label="Previous year" disabled={at <= 0} onClick={() => onChange(years[at - 1].value)}>←</button>
      <select id={id} className="field-box" value={value} onChange={(event) => onChange(Number(event.target.value))}>
        {years.map((year) => <option key={year.value} value={year.value}>{year.label}</option>)}
      </select>
      <button type="button" className="action" aria-label="Next year" disabled={at >= years.length - 1} onClick={() => onChange(years[at + 1].value)}>→</button>
    </div>
  );
}
