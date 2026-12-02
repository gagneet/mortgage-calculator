# T016 — Migrate off Create React App

Status: todo · Priority: P1 · Area: tooling (`package.json`, config files)

## Problem
`react-scripts` 5.0.1 is deprecated and frozen. Its toolchain (webpack-dev-server, jest 27, babel, svgo, workbox…) accounts for **all 30 remaining `npm audit` findings** (1 critical, 14 high). They are dev and build-time only, but they cannot be fixed without `overrides` or `--force`, and both are ruled out.
CRA also blocks: `@testing-library/jest-dom` 8 (needs Vitest), Tailwind 4 (`@tailwindcss/postcss`), and modern Jest.

## Acceptance tests
- [ ] All 64 existing tests pass under Vitest (`globals: true`, `environment: 'jsdom'`). Tests import `vitest`'s `vi` only if needed.
- [ ] `npm run build` writes to `build/` (keep the path so `scripts/deploy.sh` is unchanged), with relative asset paths (`base: './'`).
- [ ] `npm audit` reports 0 high or critical findings.
- [ ] `npm ls` shows no peer-dependency errors, and `package.json` has no `overrides`.

## Steps
1. `npm i -D vite @vitejs/plugin-react vitest jsdom`, then remove `react-scripts`.
2. Move `public/index.html` to the root as the Vite entry. Note that a root `index.html` already exists (the legacy app, T018), so do T018 first.
3. Rename `.js` files that contain JSX to `.jsx`, or set `esbuild.loader` for `.js`.
4. Add ESLint 9 flat config with `eslint-plugin-react-hooks`. CRA's built-in lint goes away.
5. Optional follow-up: Tailwind 4 (`@import "tailwindcss"`, `@tailwindcss/vite`), then delete `tailwind.config.js` and `postcss.config.js`.
6. Update CLAUDE.md, README and `.github/copilot-instructions.md` commands.
