# Requirements 2 — WCAG & Colour Science

## WC-1 Correct WCAG 2.x Metrics
- WC-1.1 Implement relative luminance per WCAG 2.x:
  linearise each sRGB channel `c/255` with
  `c ≤ 0.04045 ? c/12.92 : ((c+0.055)/1.055)^2.4`, then
  `L = 0.2126R + 0.7152G + 0.0722B`.
- WC-1.2 `contrastRatio(a,b) = (Lmax+0.05)/(Lmin+0.05)`.
- WC-1.3 Do **not** use the approximate `metrics.getLuminance` for WCAG decisions.
- WC-1.4 Unit-test against known values (e.g. black/white = 21, `#777` on white ≈ 4.48).

## WC-2 Required Contrast Pairs (dark theme)
| Pair (foreground on background) | Minimum |
|---------------------------------|---------|
| Body text (`--slskd-color`) on page/secondary/overlay/tertiary surfaces | 4.5:1 |
| Muted text (`--slskd-color-subtle`) on those surfaces | 4.5:1 (floor 3:1 for large) |
| Links / accent (`--slskdn-accent-primary`) on surfaces | 3:1 |
| Focus/affordance outline on surfaces 6–9 | 3:1 (matches existing test) |
| Semantic text on their muted backgrounds | 4.5:1 |
| Button/label text on button background | 4.5:1 |

## WC-3 Auto-Correction (Contrast Guard)
- WC-3.1 For each failing pair, adjust the **foreground** OkLCh lightness away from the
  background lightness in bounded steps until the ratio passes.
- WC-3.2 Preserve hue and chroma; desaturate only if lightness alone cannot reach target.
- WC-3.3 Deterministic: same input → same output; max N iterations; clamp to gamut.
- WC-3.4 Never modify the fixed semantic colours' hue; only lightness within their role.
- WC-3.5 Report every adjustment (ΔL, before/after ratio) to the contrast report.

## WC-4 Non-Text Contrast (UI components)
- WC-4.1 Component boundaries (inputs, buttons, dividers) that convey state ≥ 3:1.
- WC-4.2 Focus indicator ≥ 3:1 against adjacent colours (WCAG 2.2 SC 1.4.11 / 2.4.13).

## WC-5 Colour Science Fidelity
- WC-5.1 OkLCh used for perceptual lightness adjustments (better than HSL for WCAG).
- WC-5.2 Gamut-map by reducing chroma when OkLCh→sRGB is out of gamut.
- WC-5.3 11-step scale generated with `variantCount = 5` via `generateVariants`
  (5 dark + base + 5 light) so it maps 1:1 onto the existing scale index model.

## WC-6 Validation & Reporting
- WC-6.1 `wcag.test.ts` covers luminance, ratio, guard convergence, idempotence.
- WC-6.2 `customTheme.test.ts` asserts **all** required pairs pass for a matrix of
  generated configs (rules × strategies × spaces).
- WC-6.3 Designer shows a live pass/fail list; Save is disabled while any required
  pair fails after the guard (guard should make this unreachable, but UI still guards).
- WC-6.4 Existing `themes.test.js` focus-≥3:1 assertion remains green.

## WC-7 Documented Limits
- WCAG contrast is necessary, not sufficient: colour-blindness (CVD) and non-colour
  cues are out of scope for v1 but noted in the design doc as future work.
- Auto-adjust may slightly shift the user's chosen hue's perceived lightness; this is
  reported, not hidden.