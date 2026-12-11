import { describe, expect, it } from 'vitest';
import {
  adjustLightnessForContrast,
  contrastRatio,
  guardScales,
  hexToOkLch,
  relativeLuminance,
  scaleToHex,
} from './index';
import type { ContrastPairRequirement, Scales } from './index';

const rgb = (hex: string) => {
  const channels = hex.replace('#', '');
  const int = parseInt(channels.length === 3 ? channels.split('').map((c) => c + c).join('') : channels, 16);
  return { r: (int >> 16) & 255, g: (int >> 8) & 255, b: int & 255 };
};

describe('relativeLuminance / contrastRatio', () => {
  it('gives black/white a 21:1 ratio', () => {
    expect(contrastRatio(rgb('#000000'), rgb('#ffffff'))).toBeCloseTo(21, 2);
  });

  it('matches the WCAG reference for #767676 on white (~4.54)', () => {
    expect(contrastRatio(rgb('#767676'), rgb('#ffffff'))).toBeCloseTo(4.54, 2);
  });

  it('puts #777 on white below 4.5', () => {
    expect(contrastRatio(rgb('#777777'), rgb('#ffffff'))).toBeLessThan(4.5);
  });

  it('computes relative luminance of white as 1', () => {
    expect(relativeLuminance(rgb('#ffffff'))).toBeCloseTo(1, 5);
  });
});

describe('adjustLightnessForContrast', () => {
  it('leaves a passing pair unchanged', () => {
    const result = adjustLightnessForContrast('255 255 255', '0 0 0', 4.5);
    expect(result.adjusted).toBe(false);
    expect(result.ratio).toBeGreaterThanOrEqual(4.5);
  });

  it('nudges a failing pair until it passes when the target is reachable', () => {
    // Mid-grey on a dark-grey background is below 4.5 but can reach it by lightening.
    const result = adjustLightnessForContrast('128 128 128', '40 40 40', 4.5);
    expect(result.adjusted).toBe(true);
    expect(result.ratio).toBeGreaterThanOrEqual(4.5);
  });

  it('preserves OkLCh hue within tolerance when darkening stays in gamut', () => {
    // Light violet on a light background darkens to reach the target while staying chromatic.
    const result = adjustLightnessForContrast('200 176 240', '245 245 245', 4.5);
    const before = hexToOkLch('#c8b0f0');
    const after = hexToOkLch(scaleToHex(result.color));
    const delta = Math.abs(before.h - after.h);
    expect(Math.min(delta, 360 - delta)).toBeLessThan(15);
  });
});

describe('guardScales', () => {
  const failingScales: Scales = {
    surface: Array(11).fill('40 40 40'),
    primary: Array(11).fill('128 128 128'),
    secondary: Array(11).fill('128 128 128'),
    text: '128 128 128',
    textDirection: 1,
  };

  const requirements: ContrastPairRequirement[] = [
    { label: 'Body on page', foreground: 'text', background: 'surface:9', minRatio: 4.5 },
    { label: 'Accent on page', foreground: 'primary:5', background: 'surface:9', minRatio: 3 },
  ];

  it('converges so every required pair passes', () => {
    const result = guardScales(failingScales, requirements);
    expect(result.allPass).toBe(true);
    expect(result.report.every((entry) => entry.pass)).toBe(true);
  });

  it('is idempotent', () => {
    const once = guardScales(failingScales, requirements);
    const twice = guardScales(once.scales, requirements);
    expect(twice.scales).toEqual(once.scales);
  });

  it('reports the adjustments it made', () => {
    const result = guardScales(failingScales, requirements);
    expect(result.adjustments.length).toBeGreaterThan(0);
    for (const adjustment of result.adjustments) {
      expect(adjustment.afterRatio).toBeGreaterThanOrEqual(adjustment.beforeRatio);
    }
  });

  it('nudges the background when the foreground is fixed', () => {
    const scales: Scales = {
      surface: Array(11).fill('128 128 128'),
      primary: Array(11).fill('128 128 128'),
      secondary: Array(11).fill('128 128 128'),
      text: '0 0 0',
      textDirection: 1,
    };
    const result = guardScales(scales, [
      { label: 'Fixed on page', foreground: 'color', background: 'surface:9', minRatio: 4.5 },
    ]);
    expect(result.allPass).toBe(true);
    expect(result.scales.surface[9]).not.toBe('128 128 128');
    expect(result.adjustments).toHaveLength(1);
    expect(result.adjustments[0].after).toBe(result.scales.surface[9]);
  });

  it('does not break an earlier passing pair when nudging a shared background', () => {
    const scales: Scales = {
      surface: Array(11).fill('255 255 255'),
      primary: Array(11).fill('128 128 128'),
      secondary: Array(11).fill('128 128 128'),
      text: '0 0 0',
      textDirection: 1,
    };
    const result = guardScales(scales, [
      { label: 'Text on page', foreground: 'text', background: 'surface:9', minRatio: 4.5 },
      { label: 'Fixed on page', foreground: 'color', background: 'surface:9', minRatio: 4.5 },
    ]);
    // Darkening surface:9 would fix the fixed-foreground pair but drop black text
    // on it below 4.5:1. Earlier pairs take priority, so the nudge is rolled back:
    // the earlier pair still passes and the later pair is reported as failing.
    expect(result.report[0].pass).toBe(true);
    expect(result.report[0].ratio).toBeGreaterThanOrEqual(4.5);
    expect(result.report[1].pass).toBe(false);
    expect(result.allPass).toBe(false);
    expect(result.scales.surface[9]).toBe('255 255 255');
    expect(result.adjustments).toHaveLength(0);
  });

  it('records the current value as adjustment.before when a reference is adjusted twice', () => {
    const scales: Scales = {
      surface: Array(11).fill('40 40 40'),
      primary: Array(11).fill('128 128 128'),
      secondary: Array(11).fill('128 128 128'),
      text: '90 90 90',
      textDirection: 1,
    };
    scales.surface[8] = '120 120 120';
    const result = guardScales(scales, [
      { label: 'one', foreground: 'text', background: 'surface:9', minRatio: 4.5 },
      { label: 'two', foreground: 'text', background: 'surface:8', minRatio: 4.5 },
    ]);
    expect(result.adjustments.length).toBeGreaterThanOrEqual(2);
    expect(result.adjustments[1].before).toBe(result.adjustments[0].after);
  });
});