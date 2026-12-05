import { describe, expect, it } from 'vitest';
import { HarmonyRule, maxSatForSpace, VariantStrategy } from '../color';
import { DEFAULT_CUSTOM_THEME, validateCustomTheme } from './customTheme';
import {
  NO_LOCKS,
  THEMED_RANDOMIZERS,
  randomizeFull,
  randomizeParameter,
  randomizeThemed,
  type RandomFn,
  type RandomizerLocks,
} from './randomizers';

/** Deterministic PRNG so assertions are reproducible. */
const mulberry32 = (seed: number): RandomFn => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const ALL_LOCKED: RandomizerLocks = { hue: true, saturation: true, lightness: true };

const expectValid = (config: ReturnType<typeof randomizeFull>) => {
  expect(config.version).toBe(DEFAULT_CUSTOM_THEME.version);
  expect(config.variantCount).toBe(5);
  expect(Object.values(HarmonyRule)).toContain(config.harmonyRule);
  expect(Object.values(VariantStrategy)).toContain(config.variantStrategy);
  expect(config.angle).toBeGreaterThanOrEqual(0);
  expect(config.angle).toBeLessThanOrEqual(180);
  expect(config.contrast).toBeGreaterThanOrEqual(10);
  expect(config.contrast).toBeLessThanOrEqual(100);
  const maxSat = maxSatForSpace(config.colorSpace);
  expect(config.baseColor.s).toBeGreaterThanOrEqual(0);
  expect(config.baseColor.s).toBeLessThanOrEqual(maxSat);
  expect(config.baseColor.l).toBeGreaterThanOrEqual(0);
  expect(config.baseColor.l).toBeLessThanOrEqual(100);
  expect(config.baseColor.h).toBeGreaterThanOrEqual(0);
  expect(config.baseColor.h).toBeLessThan(360);
  // The config must survive a validate round-trip unchanged.
  expect(validateCustomTheme(config)).toEqual(config);
};

describe('randomizeFull', () => {
  it('produces a valid config with variantCount pinned to 5', () => {
    const rng = mulberry32(1);
    expectValid(randomizeFull(DEFAULT_CUSTOM_THEME, NO_LOCKS, rng));
  });

  it('is deterministic for a given seed', () => {
    const a = randomizeFull(DEFAULT_CUSTOM_THEME, NO_LOCKS, mulberry32(42));
    const b = randomizeFull(DEFAULT_CUSTOM_THEME, NO_LOCKS, mulberry32(42));
    expect(a).toEqual(b);
  });

  it('preserves every locked base-colour channel', () => {
    const rng = mulberry32(7);
    const next = randomizeFull(DEFAULT_CUSTOM_THEME, ALL_LOCKED, rng);
    expect(next.baseColor).toEqual(DEFAULT_CUSTOM_THEME.baseColor);
  });

  it('preserves only the locked channels', () => {
    const rng = mulberry32(9);
    const locks: RandomizerLocks = { hue: true, saturation: false, lightness: true };
    const next = randomizeFull(DEFAULT_CUSTOM_THEME, locks, rng);
    expect(next.baseColor.h).toBe(DEFAULT_CUSTOM_THEME.baseColor.h);
    expect(next.baseColor.l).toBe(DEFAULT_CUSTOM_THEME.baseColor.l);
  });
});

describe('randomizeThemed', () => {
  it('produces a valid config for every curated style', () => {
    for (const meta of THEMED_RANDOMIZERS) {
      const rng = mulberry32(meta.id.length * 131 + meta.label.length);
      expectValid(randomizeThemed(DEFAULT_CUSTOM_THEME, meta.id, NO_LOCKS, rng));
    }
  });

  it('chaos stays in range for both colour spaces', () => {
    for (const colorSpace of ['HSL', 'OkLCh'] as const) {
      const base = { ...DEFAULT_CUSTOM_THEME, colorSpace };
      const rng = mulberry32(21);
      const next = randomizeThemed(base, 'chaos', NO_LOCKS, rng);
      expectValid(next);
      expect(next.baseColor.s).toBeLessThanOrEqual(maxSatForSpace(next.colorSpace));
    }
  });

  it('respects locks while still applying the style harmony/strategy', () => {
    const rng = mulberry32(5);
    const next = randomizeThemed(DEFAULT_CUSTOM_THEME, 'pastel', ALL_LOCKED, rng);
    expect(next.baseColor).toEqual(DEFAULT_CUSTOM_THEME.baseColor);
    expect(next.variantStrategy).toBe(VariantStrategy.PASTEL);
  });
});

describe('randomizeParameter', () => {
  it('changes only the targeted parameter', () => {
    const rng = mulberry32(3);
    const next = randomizeParameter(DEFAULT_CUSTOM_THEME, 'angle', NO_LOCKS, rng);
    expect(next.baseColor).toEqual(DEFAULT_CUSTOM_THEME.baseColor);
    expect(next.harmonyRule).toBe(DEFAULT_CUSTOM_THEME.harmonyRule);
    expect(next.variantStrategy).toBe(DEFAULT_CUSTOM_THEME.variantStrategy);
    expect(next.contrast).toBe(DEFAULT_CUSTOM_THEME.contrast);
  });

  it('is a no-op (same reference) when the channel is locked', () => {
    const rng = mulberry32(3);
    expect(randomizeParameter(DEFAULT_CUSTOM_THEME, 'hue', ALL_LOCKED, rng)).toBe(DEFAULT_CUSTOM_THEME);
    expect(randomizeParameter(DEFAULT_CUSTOM_THEME, 'saturation', ALL_LOCKED, rng)).toBe(DEFAULT_CUSTOM_THEME);
    expect(randomizeParameter(DEFAULT_CUSTOM_THEME, 'lightness', ALL_LOCKED, rng)).toBe(DEFAULT_CUSTOM_THEME);
  });

  it('keeps saturation within the active colour space', () => {
    const rng = mulberry32(11);
    for (const colorSpace of ['HSL', 'OkLCh'] as const) {
      const base = { ...DEFAULT_CUSTOM_THEME, colorSpace };
      const next = randomizeParameter(base, 'saturation', NO_LOCKS, rng);
      expect(next.baseColor.s).toBeLessThanOrEqual(maxSatForSpace(colorSpace));
    }
  });

  it('randomizes harmony and strategy to valid enum members', () => {
    const rng = mulberry32(13);
    const harmony = randomizeParameter(DEFAULT_CUSTOM_THEME, 'harmony', NO_LOCKS, rng);
    expect(Object.values(HarmonyRule)).toContain(harmony.harmonyRule);
    const strategy = randomizeParameter(DEFAULT_CUSTOM_THEME, 'strategy', NO_LOCKS, rng);
    expect(Object.values(VariantStrategy)).toContain(strategy.variantStrategy);
  });
});