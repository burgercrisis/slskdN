# Phase 2 — WCAG Engine

## Goal
Add correct WCAG 2.x metrics and a deterministic auto-correction guard.

## Steps
1. `lib/color/wcag.ts`:
   - `srgbToLinear(channel)`, `relativeLuminance({r,g,b})`,
     `contrastRatio(a,b)`.
   - `okLchToRgb` / `rgbToOkLch` (reuse converters) for lightness nudging.
   - `adjustLightnessForContrast(fg, bg, minRatio, {preserveHueChroma})` — step fg
     OkLCh L toward/away from bg until `contrastRatio ≥ minRatio` or max iterations;
     gamut-map by chroma reduction; return `{ color, ratio, adjusted, deltaL }`.
   - `guardScales(scales, requirements)` — iterate all required pairs, adjust fg,
     return new scales + report.
2. `lib/color/wcag.test.ts`:
   - black/white = 21; `#767676` on white ≈ 4.54; `#777` on white < 4.5.
   - guard converges for a deliberately failing pair (e.g. mid-grey on mid-grey).
   - idempotence: guarding twice yields identical result.
   - hue preserved (within tolerance) after adjustment.

## Verify
`pnpm --filter @slskdn/web test -- lib/color/wcag`
`pnpm --filter @slskdn/web lint`

## Done when
All WCAG tests green; guard deterministic and bounded.