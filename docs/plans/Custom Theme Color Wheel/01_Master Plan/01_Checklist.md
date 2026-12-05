# Checklist — Custom Theme Color Wheel

Markers: `[ ]` pending · `[~]` in progress · `[x]` verified · `[!]` critical · `[?]` blocker · `[$]` locked

- [x] **Phase 1 — Colour Math Foundation**
  - [x] 1.1 Port `constants.ts`, `converters.ts`, `core.ts` into `src/web/src/lib/color/` (trimmed to HSL + OkLCh)
  - [x] 1.2 Port `harmonies.ts` and `variants.ts` verbatim (pure functions)
  - [x] 1.3 Add `lib/color/index.ts` barrel
  - [x] 1.4 Unit tests: converters round-trip, harmony offsets, variant counts
- [x] **Phase 2 — WCAG Engine**
  - [x] 2.1 Implement `lib/color/wcag.ts` (relative luminance, contrastRatio)
  - [x] 2.2 Implement `guardScales` auto-adjust (OkLCh lightness, bounded, gamut-mapped)
  - [x] 2.3 `wcag.test.ts` — known ratios, convergence, idempotence
- [x] **Phase 3 — Theme Mapping**
  - [x] 3.1 `lib/theme/customTheme.ts` — config type + defaults + validation
  - [x] 3.2 `buildScalesFromGroups` (variantCount=5 → 11 steps)
  - [x] 3.3 `buildCustomCssOverrides` → same prop set as `computeCssOverrides`
  - [x] 3.4 `customTheme.test.ts` — all required pairs pass across config matrix
- [x] **Phase 4 — Designer UI**
  - [x] 4.1 `ColorWheel.jsx` native component (pointer/touch/keyboard)
  - [x] 4.2 `DesignerControls.jsx` (rule/spread/variants/contrast/strategy/space/randomize/reset)
  - [x] 4.3 `ContrastReport.jsx` live pass/fail list
  - [x] 4.4 `ThemeDesigner.jsx` Modal shell + preview strip + Save/Export/Import
  - [x] 4.5 Scoped `ThemeDesigner.css`; a11y (dialog role, focus, Esc)
- [x] **Phase 5 — Integration & Persistence**
  - [x] 5.1 `themes.js` add `applyCustomTheme(config)`; keep `applyPalette` intact
  - [x] 5.2 `App.jsx` customTheme state, load/save/reset, apply on mount
  - [x] 5.3 `ThemeMenu.jsx` "Custom…" entry + contrast summary
  - [x] 5.4 Export/Import JSON via clipboard
- [x] **Phase 6 — Tests, Docs, Localization**
  - [x] 6.1 `ThemeDesigner.test.jsx` (open/adjust/save/reset)
  - [x] 6.2 e2e spec: create → save → reload → theme persists
  - [x] 6.3 Localization strings via `interfaceText`
  - [x] 6.4 Design doc (`docs/design/custom-theme.md`)
- [~] **Phase 7 — Verification & Review**
  - [x] 7.1 `test` (feature), `lint` (feature files), `build`, `check:bundle` green
  - [x] 7.2 Existing 21-palette tests unchanged & passing
  - [~] 7.3 `code-review` skill on the diff; fix findings
  - [ ] 7.4 Pre-handoff summary + user signoff

> Note (Phase 7): the repo baseline already has unrelated failing tests/lint
> (`AppRoutes`, `Footer`, `AdminPolicies`, `browser-process-resources`,
> `interfaceLocaleCoverage` missing legacy keys, and 2 lint errors in
> `TransferManager.jsx` / `transfers.test.js`). None touch the theme system;
> all feature tests (115) pass.