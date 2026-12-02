# Phase 1 — Colour Math Foundation

## Goal
Stand up a self-contained colour-math library under `src/web/src/lib/color/` ported from
ChromaHarmony, trimmed to HSL + OkLCh, with no new runtime dependencies.

## Steps
1. Create `src/web/src/lib/color/`.
2. Port `constants.ts` — keep `STANDARD_MAX_SAT`, `EXTENDED_MAX_SAT`,
   `isExtendedSpace`, `maxSatForSpace`; drop `warnColorFailure` (or keep a no-op).
3. Port `converters.ts` — keep `hexToHsl`, `hslToHex`, `hslToDisplay`, and the
   OkLCh↔sRGB helpers. Remove CAM02/HSLuv/LCh(uv)/IPT branches and their d3 imports.
4. Port `core.ts` — keep `normalizeHue`, `createColorStop` (HSL + OkLCh adapters only),
   `interpolateValues`.
5. Port `harmonies.ts` verbatim (pure; depends only on core/variants/constants).
6. Port `variants.ts` verbatim (pure).
7. Add `index.ts` barrel exporting the public surface.
8. Tests `lib/color/color.test.ts`:
   - HSL↔hex round-trip for representative colours.
   - OkLCh→sRGB gamut clamp.
   - `generateHarmony` returns expected group counts per rule.
   - `generateVariants(base,5,...)` returns 11 stops with base at index 5.

## Verify
`pnpm --filter @slskdn/web test -- lib/color`
`pnpm --filter @slskdn/web lint`

## Done when
Math ports compile, tests green, no external colour deps added to `package.json`.