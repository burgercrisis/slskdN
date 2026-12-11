import { describe, expect, it } from 'vitest';
import {
  generateHarmony,
  generateVariants,
  hexToHsl,
  hexToOkLch,
  hexToRgb,
  hslToHex,
  HarmonyRule,
  okLchToHex,
  VariantStrategy,
} from './index';

describe('HSL <-> hex round-trip', () => {
  it.each([
    ['#9c7cf0'], ['#000000'], ['#ffffff'], ['#ff0000'], ['#00ff00'], ['#0000ff'], ['#123456'],
  ])('round-trips %s', (hex) => {
    const { h, s, l } = hexToHsl(hex);
    expect(hslToHex(h, s, l).toLowerCase()).toBe(hex.toLowerCase());
  });
});

describe('hexToRgb', () => {
  it('expands #RGB and #RGBA (ignoring alpha)', () => {
    expect(hexToRgb('#f08')).toEqual({ r: 255, g: 0, b: 136 });
    expect(hexToRgb('#f088')).toEqual({ r: 255, g: 0, b: 136 });
  });

  it('ignores alpha in #RRGGBBAA', () => {
    expect(hexToRgb('#ff0080cc')).toEqual({ r: 255, g: 0, b: 128 });
  });

  it('rejects malformed lengths and non-hex characters', () => {
    expect(hexToRgb('#12345')).toEqual({ r: 0, g: 0, b: 0 });
    expect(hexToRgb('#12zz45')).toEqual({ r: 0, g: 0, b: 0 });
    expect(hexToRgb('#gggggg')).toEqual({ r: 0, g: 0, b: 0 });
    // Non-hex alpha digits are rejected too, not silently ignored.
    expect(hexToRgb('#abcg')).toEqual({ r: 0, g: 0, b: 0 });
    expect(hexToRgb('#ff0080zz')).toEqual({ r: 0, g: 0, b: 0 });
  });
});

describe('OkLCh <-> sRGB', () => {
  it('round-trips a mid violet within tolerance', () => {
    const { l, c, h } = hexToOkLch('#9c7cf0');
    const back = okLchToHex(l, c, h).toLowerCase();
    expect(back).toBe('#9c7cf0');
  });

  it('gamut-maps an out-of-gamut chroma to a valid hex', () => {
    const hex = okLchToHex(50, 150, 120);
    expect(hex).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it('clamps lightness extremes to black/white', () => {
    expect(okLchToHex(0, 0, 0)).toBe('#000000');
    expect(okLchToHex(100, 0, 0)).toBe('#ffffff');
  });
});

describe('generateHarmony', () => {
  it('returns 1 group for monochromatic', () => {
    const groups = generateHarmony({ h: 260, s: 60, l: 55 }, HarmonyRule.MONOCHROMATIC, 30, 5, 50, VariantStrategy.TINTS_SHADES, 'HSL');
    expect(groups).toHaveLength(1);
  });

  it('returns 3 groups for analogous', () => {
    const groups = generateHarmony({ h: 260, s: 60, l: 55 }, HarmonyRule.ANALOGOUS, 30, 5, 50, VariantStrategy.TINTS_SHADES, 'HSL');
    expect(groups).toHaveLength(3);
  });

  it('marks exactly one base as isBase for analogous', () => {
    const groups = generateHarmony({ h: 260, s: 60, l: 55 }, HarmonyRule.ANALOGOUS, 30, 5, 50, VariantStrategy.TINTS_SHADES, 'HSL');
    expect(groups.filter((group) => group.base.isBase)).toHaveLength(1);
  });

  it('produces 11 variants per group at variantCount 5', () => {
    const groups = generateHarmony({ h: 260, s: 60, l: 55 }, HarmonyRule.ANALOGOUS, 30, 5, 50, VariantStrategy.TINTS_SHADES, 'HSL');
    for (const group of groups) {
      expect(group.variants).toHaveLength(11);
    }
  });
});

describe('generateVariants', () => {
  it('returns 11 stops with the base at index 5', () => {
    const variants = generateVariants({ h: 260, s: 60, l: 55 }, 5, 50, VariantStrategy.TINTS_SHADES, 'HSL');
    expect(variants).toHaveLength(11);
    expect(variants[5].isBase).toBe(true);
  });

  it('darkens the left flank and lightens the right flank', () => {
    const variants = generateVariants({ h: 260, s: 60, l: 55 }, 5, 60, VariantStrategy.TINTS_SHADES, 'HSL');
    const left = variants[0].hsl.l;
    const base = variants[5].hsl.l;
    const right = variants[10].hsl.l;
    expect(left).toBeLessThan(base);
    expect(right).toBeGreaterThan(base);
  });
});