# T020 — Deploy is not atomic

Status: todo · Priority: P3 · Area: `scripts/deploy.sh`

## Problem
`rm -rf "${TARGET_DIR:?}"/*` runs before `cp`. The site is empty or partly copied during the copy, and if `cp` fails the site stays broken.

## Acceptance
- [ ] Copy into `${TARGET_DIR}.new`, then `mv` it into place (keep `${TARGET_DIR}.prev` for rollback), or use `rsync -a --delete build/ "$TARGET_DIR/"`.
- [ ] The existing safety guards (no empty or `/` target) stay.
- [ ] Test by running it manually against a temp directory. No test framework for shell is needed.
