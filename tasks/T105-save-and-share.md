# T105: Save, reopen and share a property

Status: todo · Priority: P1 · Type: Missing · Area: `frontend/app/page.tsx`, new `frontend/lib/scenarios.ts`

## What's wrong
Nothing is stored. Reloading the page loses every input, and a real property takes about 45 fields. This blocks every comparison and tracking feature below.

## Acceptance tests (write first)
- [ ] Named scenarios in the browser: save, open, rename, duplicate, delete. The last one reopens on reload.
- [ ] Export and import one scenario as a JSON file with a schema version. An unknown version or field shows a clear error and changes nothing.
- [ ] All storage access is in try/catch. If storage is blocked, the page works and says it can't save.
- [ ] "Start again" restores the defaults after a confirmation.
- [ ] No amounts in the URL: a link ends up in history and server logs.

## Implementation
1. New `frontend/lib/scenarios.ts`:

```ts
export interface Scenario { id: string; name: string; savedAt: string; version: 1; inputs: AnalysisRequest }
export function load(): Scenario[]            // [] when storage is empty, blocked or corrupt
export function save(list: Scenario[]): boolean  // false when storage is blocked or full
export function parse(text: string): Scenario    // throws a readable error
export const migrate = (raw: unknown): Scenario => ...  // one step per version
```

2. Storage key `property-calculator.v1`. Save 500 ms after the last change, not on each keystroke.
3. `migrate` merges saved inputs over `startingInputs`, so a field added later gets its default. The API rejects unknown fields, so drop any that no longer exist.
4. `page.tsx`: hold `scenarios` and `currentId` beside `inputs`. Two date boxes use `defaultValue`, so give `InputPanel` `key={currentId}` or they keep the old scenario's dates.
5. UI: a bar at the top of the input panel with the scenario name (editable), "Saved", and a menu: New, Duplicate, Open, Export, Import, Delete. Delete offers Undo instead of a dialog.
6. Tests: there is no frontend test runner. Add Vitest for `lib/` only, and add it to `check.sh`.

## Notes
Keep the server stateless, as `routes/property.py` promises. Accounts are a separate decision.
