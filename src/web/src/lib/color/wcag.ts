/**
 * WCAG 2.x contrast metrics and a deterministic auto-correction guard.
 *
 * The donor ChromaHarmony `metrics.getLuminance` is an explicitly documented
 * cheap approximation, not CIE relative luminance. This module implements the
 * correct WCAG 2.x relative luminance (sRGB linearisation) and contrast ratio,
 * then nudges foreground OkLCh lightness until required pairs pass.
 */

import type { RGB } from './types';
import { hexToRgb, okLchToRgb, rgbToHex, rgbToOklch } from './converters';

/** A scale is 11 `"r g b"` strings (index 0 darkest .. 10 lightest). */
export type Scales = {
  surface: string[];
  primary: string[];
  secondary: string[];
  /** Primary body text colour, `"r g b"`. */
  text: string;
  /** Direction text lightness must move for contrast: +1 lighter (dark theme), -1 darker (light theme). */
  textDirection: 1 | -1;
};

export interface ContrastPairRequirement {
  /** Human-readable label, e.g. "Body text on page". */
  label: string;
  /** CSS custom property (or scale reference) of the foreground. */
  foreground: string;
  /** CSS custom property (or scale reference) of the background. */
  background: string;
  /** Minimum contrast ratio (4.5 body, 3 large/UI). */
  minRatio: number;
}

export interface ContrastAdjustment {
  label: string;
  before: string;
  after: string;
  beforeRatio: number;
  afterRatio: number;
  deltaL: number;
}

export interface ContrastReportEntry {
  label: string;
  foreground: string;
  background: string;
  ratio: number;
  minRatio: number;
  pass: boolean;
}

export interface GuardResult {
  scales: Scales;
  report: ContrastReportEntry[];
  adjustments: ContrastAdjustment[];
  allPass: boolean;
}

/** sRGB channel (0-255) -> linear-light channel (0-1). */
export const srgbToLinear = (channel: number): number => {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

/** WCAG 2.x relative luminance of an sRGB triple (0-255 channels). */
export const relativeLuminance = (rgb: RGB): number => {
  const r = srgbToLinear(rgb.r);
  const g = srgbToLinear(rgb.g);
  const b = srgbToLinear(rgb.b);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** WCAG 2.x contrast ratio between two sRGB triples. Range 1..21. */
export const contrastRatio = (a: RGB, b: RGB): number => {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
};

const parseScaleColor = (value: string): RGB => {
  const channels = value.match(/[\d.]+/g);
  if (!channels || channels.length < 3) return { r: 0, g: 0, b: 0 };
  return {
    r: Number(channels[0]),
    g: Number(channels[1]),
    b: Number(channels[2]),
  };
};

const formatScaleColor = (rgb: RGB): string =>
  `${Math.round(rgb.r)} ${Math.round(rgb.g)} ${Math.round(rgb.b)}`;

/**
 * Nudge a foreground colour's OkLCh lightness away from the background until it
 * reaches `minRatio`. Hue and chroma are preserved; chroma is reduced only if
 * lightness alone cannot reach the target (gamut mapping). Deterministic and
 * bounded.
 */
export const adjustLightnessForContrast = (
  foreground: string,
  background: string,
  minRatio: number,
  options: { preserveHueChroma?: boolean; direction?: -1 | 1 } = {},
): { color: string; ratio: number; adjusted: boolean; deltaL: number } => {
  const fg = parseScaleColor(foreground);
  const bg = parseScaleColor(background);
  const initialRatio = contrastRatio(fg, bg);
  if (initialRatio >= minRatio) {
    return { color: foreground, ratio: initialRatio, adjusted: false, deltaL: 0 };
  }

  const bgLum = relativeLuminance(bg);
  // Move away from the background's luminance: darker bg -> lighter fg, and vice versa.
  // An explicit direction overrides this (used to keep themed text moving the right way).
  const direction = options.direction ?? (bgLum > 0.5 ? -1 : 1);

  const { l: startL, c: chroma, h } = rgbToOklch(fg.r, fg.g, fg.b);
  const preserve = options.preserveHueChroma !== false;

  const maxIterations = 64;
  let best = { color: foreground, ratio: initialRatio, l: startL };
  let currentL = startL;
  let currentC = chroma;

  for (let i = 0; i < maxIterations; i += 1) {
    currentL = Math.max(0, Math.min(100, currentL + direction * 2));
    let rgb = okLchToRgb(currentL, currentC, h);
    let candidate = formatScaleColor(rgb);
    let ratio = contrastRatio(rgb, bg);

    // If we hit the lightness limit and still fail, reduce chroma (last resort).
    if (ratio < minRatio && (currentL <= 0 || currentL >= 100) && preserve) {
      currentC = Math.max(0, currentC - Math.max(1, chroma / 16));
      rgb = okLchToRgb(currentL, currentC, h);
      candidate = formatScaleColor(rgb);
      ratio = contrastRatio(rgb, bg);
    }

    if (ratio > best.ratio) best = { color: candidate, ratio, l: currentL };
    if (ratio >= minRatio) {
      return {
        color: candidate,
        ratio,
        adjusted: true,
        deltaL: currentL - startL,
      };
    }
  }

  return {
    color: best.color,
    ratio: best.ratio,
    adjusted: best.color !== foreground,
    deltaL: best.l - startL,
  };
};

const cloneScales = (scales: Scales): Scales => ({
  surface: [...scales.surface],
  primary: [...scales.primary],
  secondary: [...scales.secondary],
  text: scales.text,
  textDirection: scales.textDirection,
});

/**
 * Resolve a scale reference (e.g. "surface:9", "primary:5", "color") to a
 * concrete `"r g b"` string. The fixed text colour is a constant light tone.
 */
const FIXED_TEXT = '241 234 223'; // --slskd-color default (#f1eadf)

const parseReference = (reference: string): { group: string; index: number } => {
  const [group, indexRaw] = reference.split(':');
  return { group, index: Number(indexRaw) };
};

const resolveColor = (reference: string, scales: Scales): string => {
  if (reference === 'color') return FIXED_TEXT;
  if (reference === 'text') return scales.text;
  const { group, index } = parseReference(reference);
  const scale = group === 'surface' ? scales.surface
    : group === 'primary' ? scales.primary
      : group === 'secondary' ? scales.secondary
        : null;
  if (!scale || Number.isNaN(index)) return FIXED_TEXT;
  return scale[Math.max(0, Math.min(scale.length - 1, index))];
};

const isAdjustable = (reference: string): boolean => {
  if (reference === 'color') return false;
  if (reference === 'text') return true;
  const { group, index } = parseReference(reference);
  if (Number.isNaN(index)) return false;
  return group === 'surface' || group === 'primary' || group === 'secondary';
};

/**
 * Adjust every required foreground/background pair in `scales` until each meets
 * its minimum ratio. Foregrounds are adjusted first (per WCAG guidance); if the
 * foreground is a fixed colour or cannot reach the target alone, the background
 * (when it is a scale colour) is nudged the other way. Returns the corrected
 * scales, a per-pair report and the list of adjustments applied.
 */
export const guardScales = (
  scales: Scales,
  requirements: ContrastPairRequirement[],
): GuardResult => {
  const next = cloneScales(scales);
  const adjustments: ContrastAdjustment[] = [];
  const report: ContrastReportEntry[] = [];

  const setColor = (reference: string, value: string): void => {
    if (reference === 'text') {
      next.text = value;
      return;
    }
    const { group, index } = parseReference(reference);
    if (group === 'surface' && next.surface[index] !== undefined) next.surface[index] = value;
    else if (group === 'primary' && next.primary[index] !== undefined) next.primary[index] = value;
    else if (group === 'secondary' && next.secondary[index] !== undefined) next.secondary[index] = value;
  };

  for (const requirement of requirements) {
    let foreground = resolveColor(requirement.foreground, next);
    let background = resolveColor(requirement.background, next);
    const beforeRatio = contrastRatio(parseScaleColor(foreground), parseScaleColor(background));

    let finalRatio = beforeRatio;

    if (beforeRatio < requirement.minRatio && isAdjustable(requirement.foreground)) {
      // The body text moves in the theme's direction so it accumulates to a
      // readable extreme across every background; other foregrounds use the
      // background-relative direction.
      const options = requirement.foreground === 'text'
        ? { direction: next.textDirection }
        : {};
      const result = adjustLightnessForContrast(foreground, background, requirement.minRatio, options);
      foreground = result.color;
      finalRatio = result.ratio;
      if (result.adjusted) {
        const before = resolveColor(requirement.foreground, next);
        setColor(requirement.foreground, foreground);
        adjustments.push({
          label: requirement.label,
          before,
          after: foreground,
          beforeRatio,
          afterRatio: finalRatio,
          deltaL: result.deltaL,
        });
      }
    }

    // Fallback: if the foreground is fixed or could not reach the target alone, nudge the
    // background (when it is a scale colour) the other way, per the documented contract.
    // The nudge is rolled back if it would break a pair that currently passes (scale
    // entries are shared between pairs, and earlier pairs take priority), or if it does
    // not improve this pair's ratio.
    if (finalRatio < requirement.minRatio && isAdjustable(requirement.background)) {
      const bgResult = adjustLightnessForContrast(background, foreground, requirement.minRatio);
      if (bgResult.adjusted) {
        const snapshot = cloneScales(next);
        const before = resolveColor(requirement.background, next);
        setColor(requirement.background, bgResult.color);

        const ratioOn = (target: Scales, req: ContrastPairRequirement): number => contrastRatio(
          parseScaleColor(resolveColor(req.foreground, target)),
          parseScaleColor(resolveColor(req.background, target)),
        );
        const tentativeRatio = ratioOn(next, requirement);
        const brokeEarlierPair = requirements
          .slice(0, report.length)
          .some((earlier) => ratioOn(snapshot, earlier) >= earlier.minRatio && ratioOn(next, earlier) < earlier.minRatio);

        if (tentativeRatio > finalRatio && !brokeEarlierPair) {
          adjustments.push({
            label: requirement.label,
            before,
            after: bgResult.color,
            beforeRatio: finalRatio,
            afterRatio: tentativeRatio,
            deltaL: bgResult.deltaL,
          });
          finalRatio = tentativeRatio;
        } else {
          next.surface = snapshot.surface;
          next.primary = snapshot.primary;
          next.secondary = snapshot.secondary;
          next.text = snapshot.text;
        }
      }
    }

    report.push({
      label: requirement.label,
      foreground: requirement.foreground,
      background: requirement.background,
      ratio: finalRatio,
      minRatio: requirement.minRatio,
      pass: finalRatio >= requirement.minRatio,
    });
  }

  // Later requirements may have mutated entries shared with earlier pairs (for
  // example a background nudge). Recompute the report from the final scales so
  // ratios and allPass describe the returned scales, not intermediate states.
  for (const entry of report) {
    const ratio = contrastRatio(
      parseScaleColor(resolveColor(entry.foreground, next)),
      parseScaleColor(resolveColor(entry.background, next)),
    );
    entry.ratio = ratio;
    entry.pass = ratio >= entry.minRatio;
  }

  return {
    scales: next,
    report,
    adjustments,
    allPass: report.every((entry) => entry.pass),
  };
};

/** Convert a `"r g b"` string to hex (helper for UI swatches). */
export const scaleToHex = (value: string): string => {
  const { r, g, b } = parseScaleColor(value);
  return rgbToHex(r, g, b);
};

/** Convert a hex colour to an `"r g b"` string (helper for tests/UI). */
export const hexToScale = (hex: string): string => formatScaleColor(hexToRgb(hex));