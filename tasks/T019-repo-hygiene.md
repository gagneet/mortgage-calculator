# T019 — Repository hygiene

Status: todo · Priority: P2

## Findings
- Untracked files in the repo root: `.venv/`, `au_property_monte_carlo_v2.py`, `au_property_monte_carlo_v3.py`, `au_property_monte_carlo_v4_package/`, `ng-cgt1/`. They are not part of this app. Move them to their own repo, or add them to `.gitignore`.
- `.idea/` (JetBrains project files) is tracked. Remove it with `git rm -r --cached .idea` and add it to `.gitignore`.
- `.claude/settings.local.json` is untracked, which is correct. Keep it that way, because it holds machine-local permissions.
- Done in v2.0.1: `package.json` had `"main": "variable-mortgage.js"` (the file does not exist) and `"version": "0.1.0"`. Fixed.

## Acceptance
- [ ] `git status` is clean after `npm ci && npm test && npm run build`.
- [ ] No IDE or virtualenv directories are tracked.
