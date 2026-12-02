# Phase 3 — Theme Mapping

## Goal
Convert a designer config into the exact CSS custom-property set the app already uses,
with WCAG enforcement in the middle.

## Steps
1. `lib/theme/customTheme.ts`:
   - `CustomThemeConfig` type: `{ version, baseColor, harmonyRule, angle, variantCount,
     contrast, variantStrategy, colorSpace }`.
   - `DEFAULT_CUSTOM_THEME` (Iris violet, Analogous, Tints & Shades, HSL).
   - `validateCustomTheme(raw)` — defensive parse; returns default on bad data.
   - `buildScalesFromGroups(groups)`:
     - require `variantCount = 5` (11 stops). Take the group whose base `isBase`
       (or the first) → `primaryScale` (11). Derive `secondaryScale` by rotating hue
       +30° (background-tint only) and `surfaceScale` by mixing toward slate like
       `createSurfaceScale`. All as `"r g b"` strings to match `themeScales` shape.
   - `buildCustomCssOverrides(scales)` — mirror `computeCssOverrides` output keys
     (`--slskd-*`, `--slskdn-*`) so downstream CSS is unchanged.
2. `lib/theme/customTheme.test.ts`:
   - For a matrix of rules × strategies × {HSL, OkLCh}: build config → scales →
     `guardScales` → assert every required pair in Requirements 2 passes.
   - Assert 11-length scales and `"r g b"` formatting.
   - Assert only primary is chromatic (secondary/surface low chroma).

## Verify
`pnpm --filter @slskdn/web test -- lib/theme/customTheme`
`pnpm --filter @slskdn/web lint`

## Done when
Matrix test proves WCAG pass for all generated themes; prop keys match existing set.