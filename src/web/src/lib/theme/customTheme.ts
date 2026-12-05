/**
 * Custom theme designer: config -> colour scales -> CSS custom-property overrides.
 *
 * Maps a designer configuration onto the exact CSS custom-property set the app
 * already uses (see `lib/themes.js` `computeCssOverrides`), with WCAG 2.2 AA
 * enforcement in the middle via `lib/color/wcag`.
 */

import {
  generateHarmony,
  HarmonyRule,
  maxSatForSpace,
  VariantStrategy,
  type ColorSpace,
  type HSL,
  type PaletteGroup,
} from '../color';
import {
  guardScales,
  hexToScale,
  type ContrastPairRequirement,
  type GuardResult,
  type Scales,
} from '../color/wcag';
import { hexToHsl, hexToRgb, hslToHex, rgbToHsl } from '../color/converters';

/** Persisted / imported custom-theme configuration. */
export interface CustomThemeConfig {
  version: number;
  baseColor: HSL;
  harmonyRule: HarmonyRule;
  /** Spread angle in degrees (0-180). */
  angle: number;
  /** Number of tints/shades per flank; 5 -> 11 stops. */
  variantCount: number;
  /** Contrast / range 10-100. */
  contrast: number;
  variantStrategy: VariantStrategy;
  colorSpace: ColorSpace;
}

export const CUSTOM_THEME_VERSION = 1;
export const CUSTOM_THEME_STORAGE_KEY = 'slskdn-custom-theme';

/** Iris violet base, Analogous rule, Tints & Shades, HSL. */
export const DEFAULT_CUSTOM_THEME: CustomThemeConfig = {
  version: CUSTOM_THEME_VERSION,
  baseColor: hexToHsl('#9c7cf0'),
  harmonyRule: HarmonyRule.ANALOGOUS,
  angle: 30,
  variantCount: 5,
  contrast: 50,
  variantStrategy: VariantStrategy.TINTS_SHADES,
  colorSpace: 'HSL',
};

const HARMONY_RULES = Object.values(HarmonyRule);
const VARIANT_STRATEGIES = Object.values(VariantStrategy);
const COLOR_SPACES: ColorSpace[] = ['HSL', 'OkLCh'];

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/**
 * Defensive parse of a persisted/imported config. Returns a fresh default when
 * the input is missing or malformed so the designer always has a valid config.
 */
export const validateCustomTheme = (raw: unknown): CustomThemeConfig => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_CUSTOM_THEME, baseColor: { ...DEFAULT_CUSTOM_THEME.baseColor } };
  }

  const input = raw as Record<string, unknown>;
  const colorSpace: ColorSpace = COLOR_SPACES.includes(input.colorSpace as ColorSpace)
    ? (input.colorSpace as ColorSpace)
    : DEFAULT_CUSTOM_THEME.colorSpace;
  // Saturation is 0-100 for HSL but chroma can reach 150 for OkLCh.
  const maxSat = maxSatForSpace(colorSpace);
  const baseColorRaw = (input.baseColor ?? {}) as Record<string, unknown>;
  const baseColor: HSL = {
    h: isFiniteNumber(baseColorRaw.h) ? ((baseColorRaw.h % 360) + 360) % 360 : DEFAULT_CUSTOM_THEME.baseColor.h,
    s: isFiniteNumber(baseColorRaw.s)
      ? clamp(baseColorRaw.s, 0, maxSat)
      : Math.min(DEFAULT_CUSTOM_THEME.baseColor.s, maxSat),
    l: isFiniteNumber(baseColorRaw.l) ? clamp(baseColorRaw.l, 0, 100) : DEFAULT_CUSTOM_THEME.baseColor.l,
  };

  return {
    version: CUSTOM_THEME_VERSION,
    baseColor,
    harmonyRule: HARMONY_RULES.includes(input.harmonyRule as HarmonyRule)
      ? (input.harmonyRule as HarmonyRule)
      : DEFAULT_CUSTOM_THEME.harmonyRule,
    angle: isFiniteNumber(input.angle) ? clamp(input.angle, 0, 180) : DEFAULT_CUSTOM_THEME.angle,
    variantCount: isFiniteNumber(input.variantCount)
      ? clamp(Math.round(input.variantCount), 1, 5)
      : DEFAULT_CUSTOM_THEME.variantCount,
    contrast: isFiniteNumber(input.contrast)
      ? clamp(input.contrast, 10, 100)
      : DEFAULT_CUSTOM_THEME.contrast,
    variantStrategy: VARIANT_STRATEGIES.includes(input.variantStrategy as VariantStrategy)
      ? (input.variantStrategy as VariantStrategy)
      : DEFAULT_CUSTOM_THEME.variantStrategy,
    colorSpace,
  };
};

/** Build the harmony groups for a config (variantCount forced to 5 -> 11 stops). */
export const buildHarmonyGroups = (config: CustomThemeConfig): PaletteGroup[] =>
  generateHarmony(
    config.baseColor,
    config.harmonyRule,
    config.angle,
    5,
    config.contrast,
    config.variantStrategy,
    config.colorSpace,
  );

const toRgbStrings = (hexes: string[]): string[] => hexes.map(hexToScale);

// Surfaces and text keep most of the base hue's chroma so the whole theme is
// strongly tinted by the wheel; the WCAG guard only nudges text lightness.
const SURFACE_SAT_FACTOR = 0.7;
const TEXT_SAT_FACTOR = 0.85;
// Lightness step between adjacent surface stops.
const SURFACE_STEP = 1.6;

/**
 * Rotate every colour in a scale by `deg` degrees of hue and desaturate it so
 * the secondary scale only tints backgrounds (Iris one-accent rule).
 */
const rotateScaleHue = (scale: string[], deg: number, saturationFactor = 0.55): string[] =>
  scale.map((value) => {
    const channels = value.split(' ').map(Number);
    const { h, s, l } = rgbToHsl(channels[0], channels[1], channels[2]);
    const rgb = hexToRgb(hslToHex(h + deg, s * saturationFactor, l));
    return `${rgb.r} ${rgb.g} ${rgb.b}`;
  });

/**
 * Convert harmony groups into the surface/primary/secondary/text colours.
 *
 * Everything is derived from the wheel:
 * - primary is the base group's variants (the accent, full chroma);
 * - secondary rotates hue ±30 and desaturates (background tint only);
 * - surface stops are muted tints of the base hue, ordered so that
 *   `surface[9]` is the page and `surface[10]` the inset;
 * - text sits opposite the page in lightness, with the gap widened by contrast.
 *
 * The base lightness selects the theme mode: a dark base (<50) yields dark
 * surfaces with light text, a light base (>=50) yields light surfaces with dark
 * text.
 */
export const buildScalesFromGroups = (groups: PaletteGroup[], contrast: number): Scales => {
  const primaryGroup = groups.find((group) => group.base.isBase) ?? groups[0];
  const primary = toRgbStrings(primaryGroup.variants.map((stop) => stop.hex));
  const baseHsl = primaryGroup.base.hsl;
  const isLight = baseHsl.l >= 50;

  const secondary = rotateScaleHue(primary, isLight ? -30 : 30);

  // page = surface[9], inset = surface[10]. Dark: index 10 darkest; light: index 10 lightest.
  const pageL = isLight ? 92 : 10;
  const surfaceSat = clamp(baseHsl.s * SURFACE_SAT_FACTOR, 0, 100);
  const surface = primary.map((_, i) => {
    const offset = (i - 9) * SURFACE_STEP * (isLight ? 1 : -1);
    return hexToScale(hslToHex(baseHsl.h, surfaceSat, clamp(pageL + offset, 0, 100)));
  });

  // Body text sits opposite the page in lightness; contrast widens the gap.
  const c = clamp(contrast, 0, 100) / 100;
  const textL = clamp(pageL + (isLight ? -1 : 1) * (18 + c * 62), 0, 100);
  const textSat = clamp(baseHsl.s * TEXT_SAT_FACTOR, 0, 100);
  const text = hexToScale(hslToHex(baseHsl.h, textSat, textL));

  return { surface, primary, secondary, text, textDirection: isLight ? -1 : 1 };
};

/** The required WCAG contrast pairs for a dark theme. */
export const CONTRAST_REQUIREMENTS: ContrastPairRequirement[] = [
  { label: 'Body text on page', foreground: 'text', background: 'surface:9', minRatio: 4.5 },
  { label: 'Body text on secondary surface', foreground: 'text', background: 'surface:8', minRatio: 4.5 },
  { label: 'Body text on overlay', foreground: 'text', background: 'surface:7', minRatio: 4.5 },
  { label: 'Body text on tertiary surface', foreground: 'text', background: 'surface:6', minRatio: 4.5 },
  // Fields, dropdowns and tables paint their background with the inset surface
  // and their text with the body colour, so this pair must hold.
  { label: 'Field text on inset', foreground: 'text', background: 'surface:10', minRatio: 4.5 },
  { label: 'Field text on hover', foreground: 'text', background: 'surface:5', minRatio: 4.5 },
  { label: 'Muted text on page', foreground: 'secondary:3', background: 'surface:9', minRatio: 4.5 },
  { label: 'Muted text on secondary surface', foreground: 'secondary:3', background: 'surface:8', minRatio: 4.5 },
  { label: 'Muted text on overlay', foreground: 'secondary:3', background: 'surface:7', minRatio: 4.5 },
  { label: 'Muted text on tertiary surface', foreground: 'secondary:3', background: 'surface:6', minRatio: 4.5 },
  { label: 'Placeholder on inset', foreground: 'secondary:3', background: 'surface:10', minRatio: 4.5 },
  { label: 'Accent on page', foreground: 'primary:5', background: 'surface:9', minRatio: 3 },
  { label: 'Accent on secondary surface', foreground: 'primary:5', background: 'surface:8', minRatio: 3 },
  { label: 'Accent on overlay', foreground: 'primary:5', background: 'surface:7', minRatio: 3 },
  { label: 'Accent on tertiary surface', foreground: 'primary:5', background: 'surface:6', minRatio: 3 },
  { label: 'Focus outline on surface 6', foreground: 'primary:0', background: 'surface:6', minRatio: 3 },
  { label: 'Focus outline on surface 7', foreground: 'primary:0', background: 'surface:7', minRatio: 3 },
  { label: 'Focus outline on surface 8', foreground: 'primary:0', background: 'surface:8', minRatio: 3 },
  { label: 'Focus outline on surface 9', foreground: 'primary:0', background: 'surface:9', minRatio: 3 },
];

export interface BuildResult {
  scales: Scales;
  guard: GuardResult;
}

/** Build guarded scales from already-generated harmony groups. */
export const buildGuardedScalesFromGroups = (
  groups: PaletteGroup[],
  contrast: number,
): BuildResult => {
  const scales = buildScalesFromGroups(groups, contrast);
  const guard = guardScales(scales, CONTRAST_REQUIREMENTS);
  return { scales: guard.scales, guard };
};

/** Build scales for a config and run the WCAG guard. */
export const buildGuardedScales = (config: CustomThemeConfig): BuildResult =>
  buildGuardedScalesFromGroups(buildHarmonyGroups(config), config.contrast);

/**
 * Mirror `computeCssOverrides` in `lib/themes.js` so downstream CSS is
 * unchanged. Returns a map of CSS custom property -> value.
 */
export const buildCustomCssOverrides = (scales: Scales): Record<string, string> => {
  const pRgb = (i: number) => scales.primary[i];
  const sRgb = (i: number) => scales.surface[i];
  const secRgb = (i: number) => scales.secondary[i];
  const s = (i: number) => `rgb(${scales.surface[i]})`;
  const sec = (i: number) => `rgb(${scales.secondary[i]})`;
  const p = (i: number) => `rgb(${scales.primary[i]})`;

  return {
    '--slskd-primary-background': s(9),
    '--slskd-secondary-background': s(8),
    '--slskd-overlay-background': s(7),
    '--slskd-tertiary-background': s(6),
    '--slskd-tertiary-border-color': `rgba(${pRgb(8)}, 0.24)`,
    '--slskd-subtle-background': `rgba(${pRgb(4)}, 0.13)`,
    '--slskd-color': `rgb(${scales.text})`,
    '--slskd-color-subtle': sec(3),
    '--slskd-hover-background': s(5),
    '--slskd-color-inset': s(10),
    '--slskd-emphasis-background': p(6),
    '--slskdn-accent-primary': p(5),
    '--slskdn-accent-primary-hover': p(4),
    '--slskdn-accent-primary-muted': `rgba(${pRgb(5)}, 0.18)`,
    '--slskdn-accent-primary-border': `rgba(${pRgb(5)}, 0.26)`,
    '--slskdn-accent-warm': p(5),
    '--slskdn-accent-warm-hover': p(4),
    '--slskdn-accent-warm-muted': `rgba(${pRgb(5)}, 0.18)`,
    '--slskdn-nav-background': s(9),
    '--slskdn-nav-border': `rgba(${pRgb(5)}, 0.24)`,
    '--slskdn-footer-background': s(9),
    '--slskdn-footer-shadow': `0 -1px 0 rgba(${pRgb(5)}, 0.14)`,
    '--slskdn-theme-trigger-background': s(6),
    '--slskdn-theme-trigger-hover-background': s(5),
    '--slskdn-theme-menu-background': s(7),
    '--slskdn-theme-menu-active-background': s(4),
    '--slskdn-theme-menu-shadow': `0 16px 38px rgba(0,0,0,0.5)`,
    '--slskdn-surface-shadow': `0 12px 28px rgba(0,0,0,0.3)`,
    '--slskdn-surface-shadow-soft': `0 6px 16px rgba(0,0,0,0.24)`,
    '--slskdn-focus-ring': `0 0 0 3px rgba(${pRgb(5)}, 0.42)`,
    '--slskdn-affordance-hover-background': `rgba(${pRgb(5)}, 0.14)`,
    '--slskdn-affordance-active-background': `rgba(${pRgb(5)}, 0.24)`,
    '--slskdn-affordance-outline': p(0),
  };
};

/**
 * Full pipeline from pre-built harmony groups: guarded scales + CSS overrides +
 * report. Lets callers that already need the groups (e.g. the designer wheel)
 * avoid generating the harmony twice per change.
 */
export const buildCustomThemeFromGroups = (
  groups: PaletteGroup[],
  contrast: number,
): { overrides: Record<string, string>; guard: GuardResult } => {
  const { scales, guard } = buildGuardedScalesFromGroups(groups, contrast);
  return { overrides: buildCustomCssOverrides(scales), guard };
};

/** Full pipeline: config -> guarded scales + CSS overrides + report. */
export const buildCustomTheme = (
  config: CustomThemeConfig,
): { overrides: Record<string, string>; guard: GuardResult } =>
  buildCustomThemeFromGroups(buildHarmonyGroups(config), config.contrast);