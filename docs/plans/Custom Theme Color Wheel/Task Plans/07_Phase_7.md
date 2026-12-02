# Phase 7 — Verification & Review

## Goal
Prove the whole feature is correct, safe, and does not regress existing behaviour.

## Steps
1. Full web checks:
   - `pnpm --filter @slskdn/web test`
   - `pnpm --filter @slskdn/web lint`
   - `pnpm --filter @slskdn/web build`
   - `pnpm --filter @slskdn/web check:bundle`
   - targeted e2e (`--grep "custom theme"`).
2. Regression: confirm `themes.test.js` (21 palettes + focus ≥ 3:1) passes untouched.
3. Manual smoke: create/save/reload/reset; keyboard + touch on wheel; light mode unaffected.
4. Run `code-review` skill on the diff; resolve all correctness/security/perf findings.
5. Confirm no new runtime deps in `package.json` (or re-baseline bundle if fallback used).
6. Pre-handoff summary for user signoff; update `00_context.md` checkpoint;
   append to `Reports/01_Master_Log.md`.

## Done when
All checks green, review findings resolved, user has signed off.