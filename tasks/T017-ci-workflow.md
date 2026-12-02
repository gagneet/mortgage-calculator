# T017 — No CI

Status: todo · Priority: P1 · Area: `.github/workflows/`

## Problem
Tests only run in `scripts/deploy.sh` or by hand. Dependabot PRs (for example #25) report "no checks", so they get merged without being tested.

## Acceptance
- [ ] `.github/workflows/ci.yml`: on push and pull_request, `npm ci` → `CI=true npm test -- --watchAll=false` → `npm run build`, on Node 22 and 24.
- [ ] Branch protection on `master` requires that check (a GitHub setting; record it in the README).
- [ ] `.github/dependabot.yml` groups npm minor and patch updates weekly and ignores `react-scripts` majors until T016 is done.

## Notes
The `renovate/configure` onboarding branch was deleted on 2026-12-02. Use Dependabot only.
