# T018 — Legacy `index.html` + `js/` app

Status: todo · Priority: P1 · Area: `/index.html`, `/js/**` (2,594 lines)

## Problem
- The pre-React calculator (v1.1.0) is still tracked at the repo root. It is not part of the CRA build (`public/index.html` is), so it is dead code unless something serves the root directly.
- It loads `xlsx@0.18.5`, `Chart.js@3.9.1` and `moment@2.29.4` from cdnjs **without Subresource Integrity**. xlsx 0.18.5 has known prototype-pollution and ReDoS advisories (CVE-2023-30533, CVE-2024-22363), and SheetJS no longer publishes fixed versions to npm or cdnjs.
- A root `index.html` will clash with the Vite entry in T016.

## Acceptance
- [ ] Decide: **delete** (it stays in git history at `v1.1.0`–`v1.4.0`) or move to `legacy/` and stop serving it.
- [ ] If it is kept and served: add `integrity` and `crossorigin` attributes, and switch xlsx to `https://cdn.sheetjs.com/xlsx-0.20.3/...` or remove the import feature.
- [ ] Check that `/var/www/mortgage-calculator` (the deploy target) does not serve the legacy files.

## Notes
If the spreadsheet import feature is wanted in the React app, write a new task for it. Do not port `FormInputHelper.js`.
