import { describe, expect, it } from 'vitest';
import { HarmonyRule, VariantStrategy } from '../color';
import {
  buildCustomTheme,
  buildGuardedScales,
  buildScalesFromGroups,
  buildHarmonyGroups,
  CONTRAST_REQUIREMENTS,
  DEFAULT_CUSTOM_THEME,
  validateCustomTheme,
  type CustomThemeConfig,
} from './customTheme';

const MATRIX: CustomThemeConfig[] = [];
for (const harmonyRule of [HarmonyRule.ANALOGOUS, HarmonyRule.COMPLEMENTARY, HarmonyRule.TRIADIC, HarmonyRule.MONOCHROMATIC]) {
  for (const variantStrategy of [VariantStrategy.TINTS_SHADES, VariantStrategy.PASTEL, VariantStrategy.DEEP]) {
    for (const colorSpace of ['HSL', 'OkLCh'] as const) {
      MATRIX.push({ ...DEFAULT_CUSTOM_THEME, harmonyRule, variantStrategy, colorSpace });
    }
  }
}

describe('validateCustomTheme', () => {
  it('returns the default for malformed input', () => {
    expect(validateCustomTheme(null)).toEqual(DEFAULT_CUSTOM_THEME);
    expect(validateCustomTheme('nope')).toEqual(DEFAULT_CUSTOM_THEME);
    expect(validateCustomTheme(42)).toEqual(DEFAULT_CUSTOM_THEME);
  });

  it('clamps out-of-range numbers', () => {
    const result = validateCustomTheme({
      baseColor: { h: 400, s: 250, l: -20 },
      angle: 999,
      variantCount: 99,
      contrast: -5,
    });
    expect(result.baseColor.h).toBeGreaterThanOrEqual(0);
    expect(result.baseColor.h).toBeLessThan(360);
    expect(result.angle).toBeLessThanOrEqual(180);
    expect(result.variantCount).toBeLessThanOrEqual(5);
    expect(result.contrast).toBeGreaterThanOrEqual(10);
  });

  it('falls back to defaults for unknown enum values', () => {
    const result = validateCustomTheme({ harmonyRule: 'Nonsense', variantStrategy: 'Nonsense', colorSpace: 'P3' });
    expect(result.harmonyRule).toBe(DEFAULT_CUSTOM_THEME.harmonyRule);
    expect(result.variantStrategy).toBe(DEFAULT_CUSTOM_THEME.variantStrategy);
    expect(result.colorSpace).toBe(DEFAULT_CUSTOM_THEME.colorSpace);
  });

  it('preserves OkLCh chroma above 100 but clamps HSL saturation to 100', () => {
    const oklch = validateCustomTheme({ colorSpace: 'OkLCh', baseColor: { h: 100, s: 140, l: 50 } });
    expect(oklch.baseColor.s).toBe(140);
    const hsl = validateCustomTheme({ colorSpace: 'HSL', baseColor: { h: 100, s: 140, l: 50 } });
    expect(hsl.baseColor.s).toBe(100);
  });
});

describe('buildScalesFromGroups', () => {
  it('produces 11-step scales formatted as "r g b"', () => {
    const groups = buildHarmonyGroups(DEFAULT_CUSTOM_THEME);
    const scales = buildScalesFromGroups(groups, DEFAULT_CUSTOM_THEME.contrast);
    for (const scale of [scales.surface, scales.primary, scales.secondary]) {
      expect(scale).toHaveLength(11);
      for (const value of scale) {
        expect(value).toMatch(/^\d+ \d+ \d+$/);
      }
    }
  });

  it('keeps only the primary chromatic (secondary/surface are low chroma)', () => {
    const groups = buildHarmonyGroups(DEFAULT_CUSTOM_THEME);
    const scales = buildScalesFromGroups(groups, DEFAULT_CUSTOM_THEME.contrast);
    const chroma = (value: string) => {
      const [r, g, b] = value.split(' ').map(Number);
      return Math.max(r, g, b) - Math.min(r, g, b);
    };
    const primaryChroma = chroma(scales.primary[5]);
    const secondaryChroma = chroma(scales.secondary[5]);
    const surfaceChroma = chroma(scales.surface[5]);
    expect(primaryChroma).toBeGreaterThan(secondaryChroma);
    expect(primaryChroma).toBeGreaterThan(surfaceChroma);
  });
});

describe('WCAG matrix', () => {
  it.each(MATRIX.map((config) => [
    `${config.harmonyRule} / ${config.variantStrategy} / ${config.colorSpace}`,
    config,
  ]))('passes every required contrast pair: %s', (_label, config) => {
    const { guard } = buildGuardedScales(config);
    expect(guard.allPass).toBe(true);
    for (const entry of guard.report) {
      expect(entry.ratio, `${entry.label} (min ${entry.minRatio})`).toBeGreaterThanOrEqual(entry.minRatio);
    }
    expect(CONTRAST_REQUIREMENTS.length).toBeGreaterThan(0);
  });
});

describe('field/dropdown readability at extreme settings', () => {
  // Regression: a very light base at high contrast used to drive the inset
  // surface (dropdown/input background) near-white, so the fixed light text
  // vanished. The inset must stay dark enough for that text.
  it.each([0, 10, 20, 30, 50, 100])(
    'keeps fixed light text readable on the inset surface (lightness %i, contrast 100)',
    (l) => {
      const config = validateCustomTheme({
        ...DEFAULT_CUSTOM_THEME,
        contrast: 100,
        baseColor: { h: 210, s: 80, l },
      });
      const { guard } = buildGuardedScales(config);
      const inset = guard.report.find((entry) => entry.label === 'Field text on inset');
      expect(inset).toBeDefined();
      expect(inset.ratio).toBeGreaterThanOrEqual(4.5);
      expect(guard.allPass).toBe(true);
    },
  );
});

describe('buildCustomTheme', () => {
  it('produces the same CSS property keys as the built-in palette overrides', () => {
    const { overrides } = buildCustomTheme(DEFAULT_CUSTOM_THEME);
    const expectedKeys = [
      '--slskd-primary-background', '--slskd-secondary-background', '--slskd-overlay-background',
      '--slskd-tertiary-background', '--slskd-tertiary-border-color', '--slskd-subtle-background',
      '--slskd-color', '--slskd-color-subtle', '--slskd-hover-background', '--slskd-color-inset',
      '--slskd-emphasis-background',
      '--slskdn-accent-primary', '--slskdn-accent-primary-hover', '--slskdn-accent-primary-muted',
      '--slskdn-accent-primary-border',
      '--slskdn-accent-warm', '--slskdn-accent-warm-hover', '--slskdn-accent-warm-muted',
      '--slskdn-nav-background', '--slskdn-nav-border',
      '--slskdn-footer-background', '--slskdn-footer-shadow',
      '--slskdn-theme-trigger-background', '--slskdn-theme-trigger-hover-background',
      '--slskdn-theme-menu-background', '--slskdn-theme-menu-active-background', '--slskdn-theme-menu-shadow',
      '--slskdn-surface-shadow', '--slskdn-surface-shadow-soft',
      '--slskdn-focus-ring',
      '--slskdn-affordance-hover-background', '--slskdn-affordance-active-background',
      '--slskdn-affordance-outline',
    ];
    expect(Object.keys(overrides).sort()).toEqual(expectedKeys.sort());
  });
});