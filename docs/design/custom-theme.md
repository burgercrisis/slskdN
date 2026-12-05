# Custom Theme Color Wheel

A built-in **theme designer** for the slskdN web UI. The user drags a colour
wheel to choose a base colour, picks a harmony rule and variant strategy, and
the app synthesises an 11-step surface/primary/secondary scale that is written
into the existing CSS custom-property theme system. Every generated theme is
validated against **WCAG 2.2 AA** and auto-corrected before it is applied.

This document records the rules, the config schema, persistence and the
documented limits. The identity rules it builds on live in
[`iris-oxide.md`](./iris-oxide.md).

## The one-accent rule (unchanged)

The designer follows the Iris "one accent hue" rule:

- Only the **primary** accent is chromatic.
- The **secondary** scale is a desaturated hue rotation (+30°) that only ever
  tints backgrounds — it never supplies a second foreground/accent hue.
- **Semantic** colours (success / warning / danger / info) are fixed and shared;
  the designer never recolours them.
- Custom themes apply in **dark mode only**; light mode is unchanged.

## Colour math

The colour math is a trimmed, dependency-free port of ChromaHarmony into
`src/web/src/lib/color/`:

| Module | Purpose |
|--------|---------|
| `types.ts` | HSL/RGB primitives, `HarmonyRule`, `VariantStrategy`, colour-stop / palette-group shapes |
| `constants.ts` | `maxSatForSpace` (HSL 100, OkLCh 150) |
| `converters.ts` | HSL↔sRGB and OkLCh↔sRGB (pure, no external deps) |
| `core.ts` | `createColorStop`, `interpolateValues`, `normalizeHue` |
| `harmonies.ts` | `generateHarmony` (22 rules) |
| `variants.ts` | `generateVariants` (27 strategies) |
| `geometry.ts` | wheel geometry (`getPosition`) |
| `wcag.ts` | correct WCAG luminance/contrast + `guardScales` auto-adjust |

No new runtime npm dependency is introduced; the OkLCh↔sRGB conversion is
implemented directly so the bundle guard (`check:bundle`) stays green.

## WCAG 2.2 AA enforcement

`lib/color/wcag.ts` implements the **correct** WCAG 2.x relative luminance
(sRGB linearisation) and `contrastRatio(a,b) = (Lmax+0.05)/(Lmin+0.05)`. The
donor's approximate `metrics.getLuminance` is **not** used for any decision.

Required foreground/background pairs (dark theme):

| Pair | Minimum |
|------|---------|
| Body text on page / secondary / overlay / tertiary surfaces | 4.5:1 |
| Muted text on those surfaces | 4.5:1 |
| Accent on those surfaces | 3:1 |
| Focus outline on surfaces 6–9 | 3:1 |
| Button label on accent | 4.5:1 |

`guardScales` is deterministic and bounded: for each failing pair it nudges the
foreground's OkLCh lightness away from the background until the ratio passes,
preserving hue and chroma and reducing chroma only as a last resort. If the
foreground is a fixed colour (body text) or cannot reach the target alone, the
background (when it is a scale colour) is nudged the other way. Every
adjustment (ΔL, before/after ratio) is reported to the designer's contrast
report. A generated theme is auto-corrected, never shipped failing.

## Configuration schema

Persisted as versioned JSON under the localStorage key `slskdn-custom-theme`:

```jsonc
{
  "version": 1,
  "baseColor": { "h": 262, "s": 68, "l": 60 }, // HSL
  "harmonyRule": "Analogous (3)",
  "angle": 30,          // spread, 0-180
  "variantCount": 5,    // 1-5 -> 3-11 stops (always 5 for themes)
  "contrast": 50,       // 10-100
  "variantStrategy": "Tints & Shades",
  "colorSpace": "HSL"   // "HSL" | "OkLCh"
}
```

`validateCustomTheme` defensively parses persisted/imported data and falls back
to the default (Iris violet, Analogous, Tints & Shades, HSL) on bad input.

## Pipeline

```
ThemeMenu ──► ThemeDesigner (Modal)
                 │  ColorWheel (native React)
                 │  DesignerControls (rule/spread/variants/contrast/strategy/space)
                 │  ContrastReport (WCAG pass/fail per pair)
                 ▼
        lib/color/*  (ported math) ──► wcag.guardScales
                 ▼
        lib/theme/customTheme.ts
            buildHarmonyGroups → buildScalesFromGroups → guardScales
            → buildCustomCssOverrides  (same keys as computeCssOverrides)
                 ▼
        lib/themes.js  applyCustomTheme(config) ──► document.documentElement
                 ▲
        App.jsx  state.customTheme + localStorage 'slskdn-custom-theme'
```

Selecting a built-in palette ignores the custom theme; **Reset palette** clears
it and reverts to the CSS defaults. Export/Import copies the config JSON via the
clipboard.

## Randomizers & locks

Ported from ChromaHarmony (`hooks/useThemedRandomizers.ts`,
`components/controls/RandBtn.tsx`) into `lib/theme/randomizers.ts`:

- **Themed randomizers** — 12 curated styles (Chaos, Cyberpunk, Cinematic,
  Pastel, Retro, Vivid, Earthy, Pop Art, Midnight, Psychedelic, Warm, Cool). Each
  constrains the base-colour hue/saturation/lightness ranges and biases the
  harmony rule and variant strategy so the result reads as a recognisable mood.
  Chaos also randomizes the colour space (HSL / OkLCh).
- **Per-parameter randomize** — a small randomize button next to the harmony
  rule, spread, contrast and variant strategy controls randomizes just that
  parameter.
- **Locks** — pin the base hue, saturation and/or lightness so the full and
  themed randomizers keep the pinned channels fixed. Locks are transient UI
  state and are not persisted in the config.

Every randomizer returns a full, valid `CustomThemeConfig`; the WCAG guard still
runs in `buildCustomTheme`, so a randomized theme is auto-corrected before it is
applied. A seeded RNG is injectable for deterministic tests.

## Documented limits

- WCAG contrast is **necessary, not sufficient**. Colour-blindness (CVD) and
  non-colour cues are out of scope for v1 and noted here as future work.
- Auto-adjust may slightly shift the user's chosen hue's perceived lightness
  (especially when gamut mapping forces desaturation at extreme lightness).
  This is reported in the contrast report, not hidden.
- The designer is dark-mode only; light mode is unchanged.