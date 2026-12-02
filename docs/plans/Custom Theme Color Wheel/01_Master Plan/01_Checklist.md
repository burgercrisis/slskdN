# Checklist — Custom Theme Color Wheel

Markers: `[ ]` pending · `[~]` in progress · `[x]` verified · `[!]` critical · `[?]` blocker · `[$]` locked

- [ ] **Phase 1 — Colour Math Foundation**
  - [ ] 1.1 Port `constants.ts`, `converters.ts`, `core.ts` into `src/web/src/lib/color/` (trimmed to HSL + OkLCh)
  - [ ] 1.2 Port `harmonies.ts` and `variants.ts` verbatim (pure functions)
  - [ ] 1.3 Add `lib/color/index.ts` barrel
  - [ ] 1.4 Unit tests: converters round-trip, harmony offsets, variant counts
- [ ] **Phase 2 — WCAG Engine**
  - [ ] 2.1 Implement `lib/color/wcag.ts` (relative luminance, contrastRatio)
  - [ ] 2.2 Implement `guardScales` auto-adjust (OkLCh lightness, bounded, gamut-mapped)
  - [ ] 2.3 `wcag.test.ts` — known ratios, convergence, idempotence
- [ ] **Phase 3 — Theme Mapping**
  - [ ] 3.1 `lib/theme/customTheme.ts` — config type + defaults + validation
  - [ ] 3.2 `buildScalesFromGroups` (variantCount=5 → 11-step surface/primary/secondary)
  - [ ] 3.3 `buildCustomCssOverrides` → same prop set as `computeCssOverrides`
  - [ ] 3.4 `customTheme.test.ts` — all required pairs pass across config matrix
- [ ] **Phase 4 — Designer UI**
  - [ ] 4.1 `ColorWheel.jsx` native component (pointer/touch/keyboard)
  - [ ] 4.2 `DesignerControls.jsx` (rule/spread/variants/contrast/strategy/space/randomize/reset)
  - [ ] 4.3 `ContrastReport.jsx` live pass/fail list
  - [ ] 4.4 `ThemeDesigner.jsx` Modal shell + preview strip + Save/Export/Import
  - [ ] 4.5 Scoped `ThemeDesigner.css`; a11y (dialog role, focus trap, Esc)
- [ ] **Phase 5 — Integration & Persistence**
  - [ ] 5.1 `themes.js` add `applyCustomTheme(config)`; keep `applyPalette` intact
  - [ ] 5.2 `App.jsx` customTheme state, load/save/reset, apply on mount
  - [ ] 5.3 `ThemeMenu.jsx` "Custom…" entry + contrast summary
  - [ ] 5.4 Export/Import JSON via clipboard
- [ ] **Phase 6 — Tests, Docs, Localization**
  - [ ] 6.1 `ThemeDesigner.test.jsx` (open/adjust/save/reset)
  - [ ] 6.2 e2e spec: create → save → reload → theme persists
  - [ ] 6.3 Localization strings via `interfaceText`
  - [ ] 6.4 Design doc (extend `iris-oxide.md` or new `docs/design/custom-theme.md`)
- [ ] **Phase 7 — Verification & Review**
  - [ ] 7.1 `test`, `lint`, `build`, `check:bundle` all green
  - [ ] 7.2 Existing 21-palette tests unchanged & passing
  - [ ] 7.3 `code-review` skill on the diff; fix findings
  - [ ] 7.4 Pre-handoff summary + user signoff