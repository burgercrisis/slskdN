# Phase 4 — Designer UI

## Goal
Build the native color-wheel designer (modal) with live preview and contrast report.

## Steps
1. `ColorWheel.jsx`:
   - Port geometry from `colorWheelGeometry.ts` (constants + `getPosition`).
   - Render conic-gradient hue ring + inner radial lightness dial (CSS, no canvas).
   - Pointer/touch drag → `onChange({h,s})`; inner dial → `onLightnessContrast`.
   - Harmony dots via `HarmonyShapes` logic (SVG).
   - Keyboard: focusable, arrows adjust hue, +/- lightness; `aria-valuetext`.
2. `DesignerControls.jsx`: rule/spread/variants/contrast/strategy/space selects &
   sliders (Semantic UI `Dropdown`/`Slider` or native inputs styled by CSS), Randomize,
   Reset.
3. `ContrastReport.jsx`: list required pairs, ratio, pass/fail badge; summary line.
4. `ThemeDesigner.jsx`:
   - Semantic `Modal` (size large), header, body two-column (wheel+controls | preview+report),
     actions: Cancel, Export, Import, Save.
   - Live preview: on any change call `buildCustomCssOverrides` + `applyCustomTheme`
     (preview); Cancel restores previous.
   - Save disabled if any required pair fails post-guard.
5. `ThemeDesigner.css` scoped (`.theme-designer ...`), no global leakage.
6. `ThemeDesigner.test.jsx`: opens, change hue updates preview, save persists, cancel reverts.

## Verify
`pnpm --filter @slskdn/web test -- ThemeDesigner`
`pnpm --filter @slskdn/web lint`

## Done when
Designer fully interactive, a11y-labelled, live WCAG report, tests green.