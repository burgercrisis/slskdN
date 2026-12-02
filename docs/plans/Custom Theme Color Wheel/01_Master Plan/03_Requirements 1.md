# Requirements 1 — Functional

## FR-1 Theme Designer Entry
- FR-1.1 `ThemeMenu` shows a "Custom…" item below the 21 palette swatches (dark mode only).
- FR-1.2 Selecting it opens a `ThemeDesigner` modal.
- FR-1.3 The designer loads the saved custom config if present, else a sensible default
  (base = Iris violet `#9c7cf0`, rule = Analogous, strategy = Tints & Shades).
- FR-1.4 Closing the modal discards uncommitted preview and restores the active theme.

## FR-2 Colour Wheel Device
- FR-2.1 A circular hue/saturation wheel; drag sets base `h` (0–360) and `s`.
- FR-2.2 An inner dial sets base `l` (lightness) and `contrast` (variant spread).
- FR-2.3 Harmony handles render the active rule's hue offsets on the wheel.
- FR-2.4 Wheel is pointer + touch accessible; keyboard focusable with arrow-key hue adjust.
- FR-2.5 Wheel respects the selected colour space's max chroma (`maxSatForSpace`).

## FR-3 Controls
- FR-3.1 Select: harmony rule (subset of the 22 rules).
- FR-3.2 Slider: spread/angle (0–180).
- FR-3.3 Slider: variant count (1–5 → 3–11 stops).
- FR-3.4 Slider: contrast/range (10–100).
- FR-3.5 Select: variant strategy (subset of the 30 strategies).
- FR-3.6 Select: colour space (HSL, OkLCh at minimum).
- FR-3.7 "Randomize" and "Reset to default" actions.

## FR-4 Live Preview
- FR-4.1 Every change recomputes palette and applies CSS vars to the document live.
- FR-4.2 A preview strip shows the 11-step surface/primary/secondary scales.
- FR-4.3 A contrast report lists each required pair with pass/fail and ratio.

## FR-5 Persistence
- FR-5.1 "Save" writes versioned JSON config to localStorage key `slskdn-custom-theme`.
- FR-5.2 Saved config is validated on read; invalid data is ignored (fallback to default).
- FR-5.3 Selecting a built-in palette clears/ignores the custom theme.
- FR-5.4 "Reset palette" clears custom theme and reverts to CSS defaults.
- FR-5.5 Export/Import config JSON via clipboard (reuse existing pattern).

## FR-6 Theming Contract
- FR-6.1 Generated theme maps onto the same CSS custom properties as built-in palettes
  (surface/primary/secondary 11-step scales + ~30 semantic props).
- FR-6.2 Only the primary accent is chromatic; secondary tints backgrounds only
  (Iris "one accent hue" rule).
- FR-6.3 Semantic colours (success/warning/danger/info) stay fixed & shared.
- FR-6.4 Custom theme applies in dark mode only; light mode unchanged.

## FR-7 Localization & A11y
- FR-7.1 All new UI strings via `interfaceText` / `LocalizedText`.
- FR-7.2 Modal has `role="dialog"`, aria labels, focus trap, Esc to close.
- FR-7.3 Controls have associated labels and aria-valuetext.

## Acceptance Criteria
- AC-1 A user can go from open → adjust → save → reload → see identical theme.
- AC-2 Reset returns to the CSS default theme with no residual custom props.
- AC-3 No console errors; no failing unit/e2e tests; lint/build/bundle green.
- AC-4 The 21 built-in palettes and their tests are untouched and passing.