// @featuretrace:property-analysis — choose the dwelling type
// Layer: frontend
// Data flow: GET /api/property/options -> DwellingPicker -> InputPanel
// Related: frontend/components/InputPanel.tsx
import type { DwellingId, Options } from "@/lib/api";

// Street elevations on a shared ground line; the filled part is the home you would own.
const DRAWINGS: Record<DwellingId, { own: string; context?: string }> = {
  house: { own: "M8 38V21L24 9l16 12v17Z" },
  townhouse: { own: "M17 38V14l7-6 7 6v24Z", context: "M3 38V14l7-6 7 6M31 14l7-6 7 6v24" },
  villa: { own: "M4 38V26l10-7 10 7v12Z", context: "M24 26l10-7 10 7v12" },
  apartment: { own: "M12 17h12v7H12Z", context: "M12 38V3h24v35M12 10h24M12 17h24M12 24h24M12 31h24M24 3v35" },
  unit: { own: "M6 26h18v12H6Z", context: "M6 38V14h36v24M6 26h36M24 14v24" },
};

interface Props {
  dwellings: Options["dwellings"];
  value: DwellingId;
  onChange: (id: DwellingId) => void;
}

/** Pick a dwelling type from drawings; works as an ordinary radio group from the keyboard. */
export default function DwellingPicker({ dwellings, value, onChange }: Props) {
  return (
    <fieldset>
      <legend className="mb-2 text-[0.9375rem]">Type of dwelling</legend>
      <div className="grid grid-cols-5 border-b-2 border-mist/50">
        {dwellings.map((dwelling) => {
          const drawing = DRAWINGS[dwelling.id];
          return (
            <label
              key={dwelling.id}
              className="group cursor-pointer rounded-t text-center text-sm text-mist has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-wattle hover:text-white"
            >
              <input
                type="radio"
                name="dwelling"
                className="sr-only"
                checked={value === dwelling.id}
                onChange={() => onChange(dwelling.id)}
              />
              <span className="block pb-1">{dwelling.label}</span>
              <svg viewBox="0 0 48 38" className="mx-auto block w-full max-w-14" aria-hidden>
                {drawing.context && <path d={drawing.context} fill="none" stroke="currentColor" strokeWidth="1.5" />}
                <path
                  d={drawing.own}
                  stroke="currentColor"
                  strokeWidth="1.5"
                  className="fill-transparent group-has-checked:fill-wattle"
                />
              </svg>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
