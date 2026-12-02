# T008 — No React error boundary

Status: todo · Priority: P2 · Area: `src/index.js`

## Problem
`calculateAmortization` throws when given an invalid frequency. Any render error unmounts the whole tree and leaves a blank page.

## Acceptance tests (write first)
- [ ] A test renders a child that throws inside the boundary and asserts that the fallback text and a "Reset" button appear.
- [ ] Clicking "Reset" re-mounts `<App />` with the default values.

## Notes
React 19 still needs a class component for this (about 15 lines). Do not add `react-error-boundary`.
