# Phase 5 — Integration & Persistence

## Goal
Wire the designer into the app's theme state and localStorage; add `applyCustomTheme`.

## Steps
1. `lib/themes.js`:
   - Add `applyCustomTheme(config)`:
     - `buildScalesFromGroups` → `guardScales` → `buildCustomCssOverrides` →
       write props to `document.documentElement` (reuse the same writer as `applyPalette`).
     - Set `root.dataset.slskdnPalette = 'custom'`.
     - `null`/invalid → clear managed props (same as `applyPalette(null)`).
   - Do not alter `THEME_PALETTES`, `getThemeTokens`, `applyPalette`, `MANAGED_PROPS`
     semantics; only extend.
2. `App.jsx`:
   - Add `customTheme` to state, initialised from `getSavedCustomTheme()`
     (localStorage `slskdn-custom-theme`, validated).
   - `setCustomTheme(config)` → persist + `applyCustomTheme` when dark; set `palette='custom'`.
   - `setPalette(id)` → when `id !== 'custom'`, ignore custom (existing behaviour).
   - On mount / theme change, if `palette === 'custom'` apply custom, else existing logic.
   - Reset (palette null) clears custom.
3. `ThemeMenu.jsx`:
   - Add "Custom…" item (dark only) → `onOpenDesigner`.
   - When `palette === 'custom'`, show a small contrast summary (e.g. "AA ✓").
4. Export/Import: clipboard JSON of `CustomThemeConfig` (reuse `navigator.clipboard`).

## Verify
`pnpm --filter @slskdn/web test -- App themes`
`pnpm --filter @slskdn/web lint`

## Done when
Custom theme survives reload; built-in palettes unaffected; reset clears custom props.