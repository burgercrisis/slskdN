# Phase 6 — Tests, Docs, Localization

## Goal
Complete automated coverage, user docs, and localized strings.

## Steps
1. e2e `e2e/custom-theme.spec.ts` (Playwright):
   - Open theme menu → Custom… → adjust → Save.
   - Reload page → custom theme still applied (check a computed CSS var).
   - Reset palette → defaults restored.
2. Extend `App.test.jsx`: custom theme open/save/reset path.
3. Localization: add keys via `interfaceText` for all new labels
   (Custom…, Save, Export, Import, Reset, contrast labels, rule/strategy names reused).
4. Docs: new `docs/design/custom-theme.md` (or extend `iris-oxide.md`) covering:
   - one-accent rule, semantic colour invariance, WCAG auto-adjust, config schema,
     localStorage key, limits (CVD out of scope).
5. Update `FEATURE_INVENTORY.md` / relevant index if the repo expects it.

## Verify
`pnpm --filter @slskdn/web test:e2e -- --grep "custom theme"`
`pnpm --filter @slskdn/web test`
`pnpm --filter @slskdn/web lint`

## Done when
e2e + unit green; docs merged; strings localized.