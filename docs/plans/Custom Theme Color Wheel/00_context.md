# Source of Truth — Custom Theme Color Wheel

## Plan Name
`Custom Theme Color Wheel`

## Status
Planning complete — awaiting user signoff before handoff to Orchestrator.

## Objective
Add a **custom theme designer** to the slskdN web UI that reuses the ChromaHarmony
color-wheel device (base-colour wheel + harmony engine + variant strategies) to let a
user generate a full dark-theme palette, and apply it through the existing runtime
palette/token pipeline — while **guaranteeing WCAG 2.2 AA contrast** on every
foreground/background pair the theme produces.

## Problem Statement
slskdN already has a runtime dark-theme palette system (`src/web/src/lib/themes.js`,
`ThemeMenu.jsx`, `App.jsx`) with 21 fixed palettes. Users cannot author their own.
ChromaHarmony (`E:\code\chromaharmony`) has a mature, embeddable color-wheel "device"
(`components/color-wheel/*`, `utils/color/*`, `Injection.tsx`) but:
- it is a separate Vite/React app with heavy deps (pixi.js, pdf-lib, @google/genai);
- it has **no WCAG enforcement** — `utils/color/metrics.ts` `getLuminance()` is an
  explicitly documented cheap approximation, **not** CIE relative luminance, and there
  is no contrast-ratio clamp anywhere.

## Key Decisions (Architect)
- **D1 — Vendor a trimmed port, not a runtime dependency or iframe.** Copy the pure
  colour math (`core`, `converters`, `harmonies`, `variants`, `constants`) into
  `src/web/src/lib/color/` and re-implement the wheel as a native slskdN React
  component. No dependency on the chromaharmony package, no iframe, no pixi/pdf/genai.
  Rationale: chromaharmony is unpublished, heavy, and only the colour math + wheel are
  needed; `Injection.tsx` proves the math is embeddable. Bundle-size guard
  (`scripts/check-bundle-size.mjs`) makes a heavy dep costly.
- **D2 — WCAG 2.2 AA, enforced by auto-adjustment.** Add a real WCAG luminance/contrast
  util and a "contrast guard" that nudges lightness (in OkLCh) until the pair passes.
  Targets: body text ≥ 4.5:1, large text / UI components / focus & accent outlines ≥ 3:1.
  A failing generated theme is auto-corrected, never shipped failing. A user-visible
  contrast report is shown in the designer.
- **D3 — Respect the Iris "one accent hue" rule** (`docs/design/iris-oxide.md`): only the
  primary accent is chromatic; semantic colours (success/warning/danger/info) are fixed
  and shared; a palette's `secondary` scale only tints backgrounds, never a 2nd accent.
- **D4 — Faithful math, curated UI.** Port the full colour math (all spaces/rules/
  strategies are pure functions) but expose a UI-tuned subset in the designer
  (base colour, harmony rule, spread, variants, contrast, strategy, colour space).
- **D5 — Reuse the existing apply pipeline.** Map generated palette → the exact CSS
  custom-property set in `themes.js` `computeCssOverrides`, persist to localStorage,
  re-apply on load, expose a "Custom…" entry in `ThemeMenu`.

## Scope
In scope:
- Ported colour math + WCAG utils under `src/web/src/lib/color/`.
- 11-step scale generation (variantCount = 5 → 11 stops) for surface/primary/secondary.
- Theme-token mapping layer (palette groups → `--slskd*` / `--slskdn-*` custom props).
- Native `ColorWheel` React component + `ThemeDesigner` modal.
- Wiring into `ThemeMenu` / `App.jsx` / localStorage; reset to built-in.
- Unit + component + e2e tests; design doc; localization strings.

Out of scope (explicitly):
- Image masker, AI generation, brand intelligence, PDF/webhook export.
- Light-mode custom palettes (existing behaviour: palettes are dark-only).
- Server-side persistence / sharing (localStorage + JSON export/import only).
- New runtime npm dependencies beyond what already exists in `src/web`.

## Constraints
- Must not break existing 21 palettes or `themes.test.js` (focus ≥ 3:1 assertion).
- Must pass `pnpm --filter @slskdn/web lint`, `test`, `build`, `check:bundle`.
- React 19 + `react-fomantic-ui` (Semantic UI) components only; no Tailwind classes.
- All CSS via existing CSS custom properties; no inline hard-coded colours in components.
- Localized strings via `interfaceText` / `LocalizedText`.

## Source References
- Target app theme system: `src/web/src/lib/themes.js`, `themes.test.js`,
  `components/ThemeMenu.jsx`, `components/App.jsx`, `components/App.css`,
  `docs/design/iris-oxide.md`.
- Donor device: `E:\code\chromaharmony\components\color-wheel\*`,
  `utils/color/{core,converters,harmonies,variants,constants,metrics}.ts`,
  `Injection.tsx`, `types.ts`.

## Checkpoint
- 2026-12-02: Planning artifacts generated; pre-handoff summary pending user approval.