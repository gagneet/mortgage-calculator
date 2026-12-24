# T157: Refresh the figures, and reset to the defaults

Status: done
Priority: P2
Type: Missing

## What was missing

"Start again" is in the menu under "All details", and it resets one property. Nothing cleared everything, and new rules or rates needed a page reload.

## As built

- `DataControls` sits at the foot of every view.
- **Refresh the figures** loads the rules and published rates again and recalculates for today. It never changes an amount.
- **Reset to defaults** asks first and offers a backup. It removes every property, the refinance offers, the deposit plan and the column choices, then
  opens the example property. "Undo the reset" works until the page is reloaded, and keeps anything entered since.
- "Import a file" reads a backup with several properties. If one can't be read, nothing is added.

## Tests

`lib.test.ts`: a backup is read whole or not at all, and a reset clears only this page's storage and can be undone.
