# Audit task backlog

Audit date: 2026-12-02, at version `v2.0.1`. Each file is one task, written for a TDD loop:
**write the failing test(s) under "Acceptance tests" first → implement → refactor → tick the checklist.**

Run tests with `CI=true npm test -- --watchAll=false`.

Status values: `todo` · `in-progress` · `done` · `wontfix`. Update the `Status:` line in the task file when it changes.

| ID | Priority | Area | Title |
|----|----------|------|-------|
| [T001](T001-qld-stamp-duty.md) | P0 | Calc | QLD stamp duty schedule is wrong |
| [T002](T002-vic-stamp-duty.md) | P0 | Calc | VIC $960k–$2M bracket uses a marginal rate instead of the whole value |
| [T003](T003-nsw-stamp-duty-and-rule-versioning.md) | P1 | Calc | NSW thresholds are stale, and duty rules have no effective dates |
| [T004](T004-unsupported-states.md) | P1 | Calc | SA/WA/TAS/ACT/NT silently use NSW rules |
| [T005](T005-final-schedule-repayment.md) | P0 | Calc | Last schedule entry overstates the repayment |
| [T006](T006-ui-disclaimer.md) | P0 | Compliance | No financial disclaimer in the UI |
| [T007](T007-empty-numeric-inputs.md) | P1 | UX | Clearing a numeric field forces it to 0 |
| [T008](T008-error-boundary.md) | P2 | UX | No React error boundary |
| [T009](T009-chart-downsampling.md) | P2 | Perf | Chart plots every period (up to 2,080 points) |
| [T010](T010-fractional-term.md) | P2 | Calc/UX | Fractional loan terms are accepted |
| [T011](T011-lmi-model.md) | P2 | Calc | LMI model ignores loan size, LMI stamp duty and the re-tiering caused by capitalising LMI |
| [T012](T012-accelerated-repayments.md) | P1 | Calc/Docs | Fortnightly "saves interest" claim is false for true fortnightly amortisation |
| [T013](T013-variable-rate-scenarios.md) | P2 | Feature | No rate-change or stress-test scenarios |
| [T014](T014-interest-only-period.md) | P3 | Feature | No interest-only period |
| [T015](T015-stamp-duty-concessions.md) | P2 | Feature | No first-home-buyer concessions or foreign surcharge |
| [T016](T016-migrate-cra-to-vite.md) | P1 | Tooling | Migrate off the deprecated Create React App (fixes 30 audit findings) |
| [T017](T017-ci-workflow.md) | P1 | Tooling | No CI; Dependabot opens PRs that no checks gate |
| [T018](T018-legacy-html-app.md) | P1 | Security/Hygiene | Legacy `index.html` + `js/` app loads vulnerable CDN scripts |
| [T019](T019-repo-hygiene.md) | P2 | Hygiene | Untracked Python scripts and a tracked `.idea/` in the repo |
| [T020](T020-atomic-deploy.md) | P3 | Ops | `deploy.sh` empties the live directory before copying |
| [T021](T021-stale-docs.md) | P2 | Docs | `docs/gap-analysis.md` has wrong figures and stale items |
| [T022](T022-split-app-component.md) | P3 | Refactor | `App.js` is a 767-line component |
| [T023](T023-cost-charts.md) | P0 | Charts | Charts that show cost (principal vs interest, strategy overlay) |
| [T024](T024-cash-rate-margin.md) | P1 | Calc/UX | Rate as cash rate + lender margin |
| [T025](T025-strata-special-levies-and-off-the-plan.md) | P2 | Calc | Strata special levies; VIC off-the-plan duty |
| [T026](T026-borrowing-power-and-true-cost.md) | P1 | Feature | Borrowing power (APRA +3% buffer); true cost incl. fees |
| [T027](T027-amortisation-table-csv.md) | P1 | Feature | Amortisation table and CSV download |
| [T028](T028-first-home-buyer-schemes.md) | P0 | Calc | First Home Guarantee: no LMI for eligible buyers |
| [T029](T029-what-happens-next-checklist.md) | P1 | UX | "What happens next" checklist with cash needed at each stage |
| [T030](T030-reduce-tenure-vs-emi.md) | P2 | Calc | Lump-sum prepayment: reduce term vs reduce repayment |
| [T031](T031-locale-packs-india-us.md) | P3 | Feature | Locale packs for India and the US |

Done: T001, T002, T005, T006, T012 (2026-12-02). Market research behind T023–T031: `docs/research/2026-12-market-research.md`.

Suggested order (remaining): T028 → T023 → T013 (stress test) → T004 → T003 → T027 → T026 → T029 → T007 → T017 → T018 → T016, then the rest.

## Package upgrade done during the audit (v2.0.1)

- react/react-dom 19.1 → 19.3.1, recharts 2.15 → 3.11.3, @testing-library/* to latest compatible, tailwindcss 3.4.19, postcss 8.5.x, autoprefixer 10.x.
- Removed unused deps: `sheetjs`, `web-vitals`, `@testing-library/user-event`. `react-scripts` was listed in both dependencies and devDependencies; it is now in devDependencies only.
- Removed the `ResizeObserver` mock from `src/setupTests.js`. Recharts 3 measures `clientWidth` (0 in jsdom) whenever a ResizeObserver exists, so the mock caused zero-size warnings.
- No `overrides`, `--force` or `--legacy-peer-deps` were used. `npm audit`: 60 → 30 findings. All 30 remaining come from the `react-scripts` toolchain and are dev-only. See T016.
- Held back on purpose: `@testing-library/jest-dom` 8 (requires Vitest), Tailwind 4 (needs a PostCSS setup that CRA cannot use), `@testing-library/user-event` 14 (was unused). All three unblock with T016.
