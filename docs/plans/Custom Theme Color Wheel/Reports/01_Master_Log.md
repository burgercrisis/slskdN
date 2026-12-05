# Master Log — Custom Theme Color Wheel

## 2026-12-02 — Planning session
- Scope assessed: **Full Planning Mode** (new feature, architecture + WCAG decisions).
- Explored target app theming: `src/web/src/lib/themes.js`, `themes.test.js`,
  `components/ThemeMenu.jsx`, `App.jsx`, `App.css`, `docs/design/iris-oxide.md`.
- Explored donor device: `E:\code\chromaharmony` — `components/color-wheel/*`,
  `utils/color/*`, `Injection.tsx`, `types.ts`, `utils/exportBuilders.ts`.
- Key findings:
  - slskdN has a working runtime palette system (21 palettes) but no user authoring.
  - ChromaHarmony color math is pure & embeddable but has **no WCAG enforcement**
    (`metrics.getLuminance` is approximate, not CIE luminance).
- Decisions D1–D5 recorded in `00_context.md` (vendor trimmed port; WCAG AA auto-guard;
  one-accent rule; faithful math/curated UI; reuse apply pipeline).
- Artifacts generated:
  - `00_context.md`
  - `01_Master Plan/00_Broad_View.md`, `01_Checklist.md`, `02_Techstack.md`,
    `03_Requirements 1.md`, `04_Requirements 2.md`, `10_Master_Codemap.mmd`
  - `Task Plans/01_Phase_1.md` … `07_Phase_7.md`
  - `Reports/01_Master_Log.md`

## Handoff
- Status: **PLAN_REQUIRED → awaiting user signoff**.
- Next: on approval, Orchestrator creates task per Phase 1 and dispatches to Coder.

## 2026-12-05 — Implementation session
- Phases 1–6 implemented; Phase 7 verification run.
- New files:
  - `src/web/src/lib/color/{types,constants,converters,core,harmonies,variants,geometry,wcag,index}.ts`
  - `src/web/src/lib/color/{color,wcag}.test.ts`
  - `src/web/src/lib/theme/customTheme.ts` + `customTheme.test.ts`
  - `src/web/src/components/ThemeDesigner/{ThemeDesigner,ColorWheel,DesignerControls,ContrastReport}.jsx` + `ThemeDesigner.css` + `ThemeDesigner.test.jsx`
  - `src/web/e2e/custom-theme.spec.ts`
  - `docs/design/custom-theme.md`
- Changed: `lib/themes.js` (`applyCustomTheme`), `components/App.jsx`, `components/ThemeMenu.jsx`, `e2e/selectors.ts`, 12 locale catalogs (new keys, English fallback).
- Verification:
  - Feature tests: 115 passed (lib/color, lib/theme, themes, ThemeDesigner, App).
  - `build` green; `check:bundle` green (4.15 MB total, within budget); `check:e2e-types` green.
  - `lint`: only 2 pre-existing errors in untouched files (`TransferManager.jsx`, `transfers.test.js`).
  - Full `test`: 5 pre-existing failing files unrelated to theming (AppRoutes, Footer, AdminPolicies, browser-process-resources, interfaceLocaleCoverage legacy keys).
- No new runtime npm dependencies added.
- Remaining: user signoff (7.4); optional deeper `code-review` pass (7.3).

## 2026-12-05 — Gap analysis & bug fixes
Found and fixed gaps beyond the original plan:
1. **OkLCh chroma clamp bug** — `validateCustomTheme` clamped `baseColor.s` to 0–100,
   corrupting OkLCh themes (chroma can be 0–150) on save/reload. Now clamps to
   `maxSatForSpace(colorSpace)`; added regression test.
2. **Preview clobbering** — App re-renders (nav poll/hub) re-applied the committed
   theme while the designer was open, wiping the live preview. Render-time apply now
   skips while `designerOpen`.
3. **Perf/robustness of `applyCustomTheme`** — now validates non-object config and
   caches computed overrides by config reference (avoids recomputing the WCAG guard on
   every App render).
4. **"Reset to default"** reset to the saved config instead of `DEFAULT_CUSTOM_THEME`.
5. **Dead "Variants" slider** — `variantCount` is fixed at 5 for the 11-step scale, so
   the slider did nothing; removed it.
6. **Inner lightness dial** rendered as a flat dark circle; now shows the radial
   lightness gradient.
7. **A11y** — wheel `role="slider"` gained `aria-valuemin/max/now`; aria label/text now
   localized via `interfaceText`.
8. **Init reconciliation** — a saved `palette='custom'` with a missing/corrupt custom
   config now falls back to defaults instead of a dangling "custom" state.
9. **Localization** — added all new keys (wheel aria, contrast requirement labels) to the
   12 catalogs; requirement labels now translate at render.
- Re-verified: 116 feature tests pass; `build` green; feature lint clean.

## 2026-12-05 — Parity pass: randomizers & settings
User feedback: the designer was missing features from the donor color app
(ChromaHarmony), specifically settings and randomizers. Ported the missing
randomizer surface into `lib/theme/randomizers.ts`:
- **Themed randomizers** — 12 curated styles (Chaos, Cyberpunk, Cinematic,
  Pastel, Retro, Vivid, Earthy, Pop Art, Midnight, Psychedelic, Warm, Cool), each
  constraining base HSL ranges and biasing harmony/strategy; Chaos also picks the
  colour space. Mapped 1:1 onto the trimmed `HarmonyRule` / `VariantStrategy`
  enums.
- **Per-parameter randomize** — `randomizeParameter` for hue/saturation/lightness/
  harmony/strategy/angle/contrast, surfaced as a RandBtn next to each control.
- **Locks (settings)** — `RandomizerLocks` pin base hue/saturation/lightness so
  full/themed randomizers keep pinned channels; transient UI state, not persisted.
- Deterministic via an injectable RNG; every output is a valid config and still
  passes through the WCAG guard in `buildCustomTheme`.
- UI: `DesignerControls` gained a Randomizer dropdown, per-control randomize
  buttons and a "Lock base colour" checkbox row; `ThemeDesigner` manages `locks`
  state and dispatches to the module.
- Tests: `randomizers.test.ts` (validity, determinism, lock preservation,
  per-parameter isolation, colour-space bounds) + 2 designer UI tests.
- Locales: added the 19 new keys to all 12 catalogs (English fallback).
- Docs: documented the randomizers & locks in `docs/design/custom-theme.md`.
- Deliberately out of scope (irrelevant to a CSS theme): donor output formats
  (CMYK/RYB/ACES/ProPhoto), image masker, AI generator, brand assets, webhooks.