# Techstack — Custom Theme Color Wheel

## Target project (`src/web`)
| Concern | Choice | Notes |
|---------|--------|-------|
| Framework | React 19 + `react-fomantic-ui` (Semantic UI) | No Tailwind; use `Modal`, `Icon`, `Menu`, `Popup` |
| Build | Vite 8 | `pnpm --filter @slskdn/web build` |
| Language | JSX + a little TS (`lib/color` ports are `.ts`) | `tsconfig` present; allow `.ts` in lib |
| Styling | CSS custom properties in `App.css` | Reuse `--slskd*` / `--slskdn-*` |
| Tests | Vitest + Testing Library + Playwright | Mirror `themes.test.js`, `App.test.jsx` |
| Lint | ESLint flat config | `pnpm --filter @slskdn/web lint` |
| Bundle guard | `scripts/check-bundle-size.mjs` | Must stay within baseline |
| Storage | `lib/storage.js` helpers | `get/setLocalStorageItem` |

## Colour math (ported from ChromaHarmony)
| Module | Source | Action |
|--------|--------|--------|
| `core.ts` | `utils/color/core.ts` | Copy, drop unused output-space adapters |
| `converters.ts` | `utils/color/converters.ts` | Copy; keep HSL + OkLCh paths |
| `harmonies.ts` | `utils/color/harmonies.ts` | Copy verbatim (pure) |
| `variants.ts` | `utils/color/variants.ts` | Copy verbatim (pure) |
| `constants.ts` | `utils/color/constants.ts` | Copy; trim `warnColorFailure` |
| `wcag.ts` | **new** | Correct WCAG luminance/contrast + auto-adjust |

### Dependency decision
- **Preferred:** port only HSL + OkLCh; implement OkLCh↔sRGB in ~40 lines of pure TS
  (no external dep) → zero bundle impact, passes `check:bundle` easily.
- **Fallback (only if OkLCh fidelity insufficient):** add `colorjs.io` (already trusted,
  actively maintained) and lazy-load the designer chunk. Must re-baseline bundle if used.
- **Rejected:** `d3-cam02`, `d3-hsluv`, `pixi.js`, `pdf-lib`, `@google/genai` — not needed
  for theming and heavy.

## New/changed files
```
src/web/src/lib/color/
  constants.ts        (ported)
  converters.ts       (ported, trimmed)
  core.ts             (ported, trimmed)
  harmonies.ts        (ported)
  variants.ts         (ported)
  wcag.ts             (new)
  index.ts            (barrel)
src/web/src/lib/theme/
  customTheme.ts      (new: config → scales → css overrides)
  customTheme.test.ts (new)
src/web/src/components/ThemeDesigner/
  ThemeDesigner.jsx   (new: Modal shell)
  ColorWheel.jsx      (new: native wheel)
  DesignerControls.jsx(new)
  ContrastReport.jsx  (new)
  ThemeDesigner.css   (new, scoped)
  ThemeDesigner.test.jsx (new)
src/web/src/lib/color/wcag.test.ts (new)
src/web/src/lib/themes.js         (edit: applyCustomTheme)
src/web/src/components/ThemeMenu.jsx (edit)
src/web/src/components/App.jsx       (edit)
src/web/src/components/App.css        (edit: designer styles)
```

## Verification commands
```
pnpm --filter @slskdn/web test
pnpm --filter @slskdn/web lint
pnpm --filter @slskdn/web build
pnpm --filter @slskdn/web check:bundle
pnpm --filter @slskdn/web test:e2e -- --grep "custom theme"
```

## Non-goals
No new backend/API. No server persistence. No changes to `src/slskd` (C#). No new
runtime deps unless the fallback above is triggered and re-baselined.