# Broad View — Custom Theme Color Wheel

## 1. Summary
Give slskdN a built-in **theme designer** powered by a ported ChromaHarmony color
wheel. The user drags the wheel to choose a base colour, picks a harmony rule and
variant strategy, and the app synthesises an 11-step surface/primary/secondary scale
that is written into the existing CSS custom-property theme system. Every generated
theme is validated against **WCAG 2.2 AA** and auto-corrected before it is applied.

## 2. Current State (what exists today)
| Area | File | Behaviour |
|------|------|-----------|
| Palette data | `src/web/src/lib/themes.js` | 21 fixed palettes → named 11-step Tailwind-style scales |
| Token build | `themes.js` `getThemeTokens` / `computeCssOverrides` | mixes scales → ~30 CSS custom props |
| Apply | `themes.js` `applyPalette(mode, id)` | writes props onto `document.documentElement` |
| Picker UI | `components/ThemeMenu.jsx` | theme list + palette swatch grid |
| State | `components/App.jsx` | `theme`, `palette` state; localStorage `slskd-theme`, `slskdn-palette` |
| CSS defaults | `components/App.css` `:root.dark` | Iris identity tokens; `--slskd*`→`--smui*` |
| WCAG (partial) | `themes.test.js` | focus outline ≥ 3:1 on dark player surfaces |

**Gap:** palettes are hard-coded; no user authoring; no general contrast enforcement.

## 3. Donor Capability (ChromaHarmony)
- `generateHarmony(base, rule, spread, variantCount, contrast, strategy, space, output)`
  → `PaletteGroup[]` (pure, framework-agnostic).
- 22 harmony rules, 30+ variant strategies, 8 colour spaces, many output spaces.
- `components/color-wheel/*` — wheel geometry, harmony shapes, main/inner handles.
- `Injection.tsx` — reference for embedding the math in another app.
- **Missing:** WCAG luminance/contrast (its `metrics.getLuminance` is approximate).

## 4. Target Architecture (component view)
```
ThemeMenu ──► ThemeDesigner (Modal)
                 │  ColorWheel (native React)
                 │  Controls (rule/spread/variants/contrast/strategy/space)
                 │  ContrastReport (WCAG pass/fail per token pair)
                 ▼
        lib/color/{core,converters,harmonies,variants,constants}.ts   (ported)
                 ▼
        lib/color/wcag.ts  (relative luminance, contrast ratio, auto-adjust)
                 ▼
        lib/theme/customTheme.ts
            generateThemeConfig(...) → PaletteGroup[]
            buildScalesFromGroups(groups) → { surface[11], primary[11], secondary[11] }
            buildCustomCssOverrides(scales) → Record<prop,value>
                 ▼
        lib/themes.js  applyCustomTheme(config)  ──► document.documentElement
                 ▲
        App.jsx  state.customTheme + localStorage 'slskdn-custom-theme'
```

## 5. Data Flow
1. User opens `Theme → Custom…`; designer loads saved config or a default.
2. Wheel/controls update `baseColor/harmonyRule/...` state (live).
3. `generateHarmony` → groups; `buildScalesFromGroups` → 11-step scales.
4. `wcag.guardScales(scales)` adjusts lightness until all required pairs pass.
5. `buildCustomCssOverrides` → CSS props; live preview applies them.
6. "Save" persists config JSON to localStorage and marks palette = `custom`.
7. On next load `App.jsx` re-applies the saved custom theme via `applyCustomTheme`.

## 6. WCAG Strategy (the "adaptation")
- Add `lib/color/wcag.ts` with **correct** WCAG 2.x relative luminance
  (sRGB linearisation) and `contrastRatio(a,b)` — replacing reliance on the
  approximate `getLuminance`.
- Define **token pair requirements** (foreground on background):
  - body text on page/surface/overlay: ≥ 4.5:1
  - muted/large text: target ≥ 4.5:1, floor 3:1
  - accent/links/focus outline on surfaces: ≥ 3:1
  - semantic colours on their muted backgrounds: ≥ 4.5:1
- `guardScales` iterates: for each failing pair, move the foreground's OkLCh
  lightness away from the background until it passes (preserve hue/chroma; desaturate
  only as a last resort). Deterministic + bounded iterations.
- Designer shows a live contrast report; Save is blocked (or auto-fixed) on failure.

## 7. Integration Points (files touched)
| File | Change |
|------|--------|
| `src/web/src/lib/color/*` | **new** ported math + `wcag.ts` |
| `src/web/src/lib/theme/customTheme.ts` | **new** config→scales→props mapping |
| `src/web/src/lib/themes.js` | add `applyCustomTheme`, extend `MANAGED_PROPS` if needed |
| `src/web/src/components/ThemeDesigner/*` | **new** modal, wheel, controls, report |
| `src/web/src/components/ThemeMenu.jsx` | add "Custom…" entry + contrast summary |
| `src/web/src/components/App.jsx` | customTheme state, persistence, apply on load |
| `src/web/src/components/App.css` | minor styles for designer (scoped) |
| `src/web/src/lib/interfaceLocale` strings | new labels |
| `docs/design/iris-oxide.md` or new doc | document custom-theme rules |
| tests | `lib/color/*.test`, `customTheme.test`, `ThemeDesigner.test`, e2e |

## 8. Risks & Mitigations
| Risk | Mitigation |
|------|-----------|
| Bundle size grows (colorjs.io) | Trim to HSL+OkLCh; verify `check:bundle`; lazy-load designer |
| Auto-adjust shifts brand hue | Preserve hue/chroma, adjust lightness only; cap shift; report deltas |
| Breaks existing 21 palettes | Keep `getThemeTokens`/`applyPalette` intact; add parallel custom path |
| WCAG false sense of security | Test util against known ratios; cover all token pairs in tests |
| localStorage bloat/corruption | Versioned, validated JSON; try/catch like `storage.js` |

## 9. Definition of Done
- User can create, preview, save, re-load, and reset a custom WCAG-AA theme.
- All existing tests pass unchanged; new tests cover math, WCAG, mapping, UI, e2e.
- Lint, build, bundle-size checks green.
- Design doc updated; localization complete.