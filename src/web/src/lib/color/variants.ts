/**
 * Variant strategy engine.
 *
 * Ported verbatim from ChromaHarmony `utils/color/variants.ts` (pure functions).
 * Each strategy is a declarative recipe; the left/right flanks share a single
 * evaluation function driven by a `sign` (-1 darken, +1 lighten).
 */

import type { ColorSpace, ColorStop, HSL } from './types';
import { VariantStrategy } from './types';
import { createColorStop, interpolateValues, normalizeHue } from './core';
import { maxSatForSpace } from './constants';

const C = {
  // Lightness multipliers (applied on top of `range`)
  LM_TINT_SHADES: 1.5,
  LM_VIBRANT: 1.0,
  LM_SHADED_BLEND: 1.5,
  LM_ATMOSPHERIC: 1.2,
  LM_DEEP: 1.8,
  LM_GLOSSY_LEFT: 1.8,
  LM_GLOSSY_RIGHT: 1.2,
  LM_HYPER: 2.0,
  LM_NEON: 2.0,
  LM_VELVET: 1.5,
  LM_CINEMATIC: 1.5,

  // Absolute lightness offsets (not scaled by `range`)
  LO_TONES: 10,
  LO_PASTEL_SAT_FLOOR: 60,
  LO_PASTEL_SAT_DROP: 30,
  LO_DEEP_L_FLOOR: 5,
  NEON_L_FLOOR: 5,
  IRIDESCENT_L_FLOOR: 10,
  CLAY_L_FLOOR: 10,
  LUMINOUS_L_FLOOR: 40,
  VELVET_L_FLOOR: 5,
  VELVET_S_FLOOR: 30,
  VELVET_L_CAP: 50,
  TOXIC_L_FLOOR: 20,
  TOXIC_L_CAP: 80,
  VINTAGE_S_FLOOR: 10,
  VINTAGE_L_FLOOR: 20,
  VINTAGE_L_CAP: 80,
  GLACIAL_L_CAP: 95,
  CINEMATIC_L_FLOOR: 10,
  CINEMATIC_L_CAP: 95,
  LUMINOUS_L_CAP: 98,
  PASTEL_L_CAP: 98,
  PASTEL_S_FLOOR: 5,
  NEON_L_CAP: 95,

  // Saturation deltas (absolute, scaled by `t` where noted)
  SD_VIBRANT: 20,
  SD_VIBRANT_RIGHT: 10,
  SD_PASTEL_RIGHT: 50,
  SD_DEEP: 10,
  SD_ACID: 20,
  SD_GLOSSY: 10,
  SD_CRYSTALLINE: 10,
  SD_CRYSTALLINE_DROP: 10,
  SD_HYPER: 1.5, // multiplier, not delta
  SD_LUMINOUS: 10,
  SD_LUMINOUS_RIGHT: 5,
  SD_HEATWAVE: 20,
  SD_TONES: 30,
  SD_VELVET_DROP: 10,
  SD_CLAY_DROP: 40,
  SD_IRIDESCENT: 10,

  // Hue deltas / target biases (degrees, absolute unless noted)
  HD_ACID: 50,
  HD_IRIDESCENT: 90,
  HD_TOXIC: 45,
  HD_RADIOACTIVE: 10,
  TARGET_H_ATMOSPHERIC: 240,
  TARGET_H_ATMOSPHERIC_RIGHT: 60,
  TARGET_H_CLAY: 30,
  TARGET_H_VINTAGE: 40,
  TARGET_H_GLACIAL: 200,
  TARGET_H_HEATWAVE: 10,
  TARGET_H_CINEMATIC: 190,
  TARGET_H_CINEMATIC_RIGHT: 30,

  // Range-scaled hue drift factors
  ATMOSPHERIC_DRIFT: 0.6,
  CLAY_DRIFT: 0.4,
  VINTAGE_DRIFT: 0.3,
  GLACIAL_DRIFT: 0.3,
  HEATWAVE_DRIFT: 0.2,
  CINEMATIC_DRIFT: 0.8,

  // Misc blend / curve constants
  MEMPHIS_STEP: 50,
  METALLIC_SINE_RANGE: 1.2,
  ATMOSPHERIC_S_RIGHT: 1.05,
  ATMOSPHERIC_S_LEFT: 0.95,
  BLEND_T: 1.0,
} as const;

interface StrategyContext {
  h: number;
  s: number;
  l: number;
  range: number;
  t: number;
  maxSat: number;
  /** -1 for left flank (darken), +1 for right flank (lighten) */
  sign: -1 | 1;
  /** Neighbor base hue when the strategy needs it, undefined for edge stops */
  neighbor: HSL | undefined;
}

type StrategyFn = (c: StrategyContext) => Partial<HSL>;

const hslDrift = (base: number, target: number, amount: number): number => {
  let dH = target - base;
  if (dH > 180) dH -= 360;
  else if (dH < -180) dH += 360;
  return normalizeHue(base + dH * amount);
};

const smoothstep = (t: number): number => t * t * (3 - 2 * t);

// Strategy table. Each entry returns the HSL adjustments for that strategy.
const STRATEGIES: Record<VariantStrategy, StrategyFn> = {
  [VariantStrategy.TINTS_SHADES]: ({ l, range, t, sign }) => ({
    l: l + sign * l * range * t * C.LM_TINT_SHADES,
  }),

  [VariantStrategy.TONES]: ({ s, l, range, t, sign }) => ({
    s: s - s * range * t,
    l: l - sign * C.LO_TONES * t,
  }),

  [VariantStrategy.VIBRANT]: ({ l, s, range, t, sign }) => ({
    l: l + sign * l * range * t * C.LM_VIBRANT,
    s: s + C.SD_VIBRANT * t * (sign < 0 ? 1 : 0.5),
  }),

  [VariantStrategy.BLEND]: ({ h, s, l, range, t, sign, neighbor }) => {
    if (!neighbor) return { l: l + sign * l * range * t };
    const blended = interpolateValues({ h, s, l }, neighbor, t * range * C.BLEND_T);
    return blended;
  },

  [VariantStrategy.SHADED_BLEND]: ({ s, l, range, t, sign, neighbor }) => {
    if (!neighbor) return { l: l + sign * l * range * t * C.LM_SHADED_BLEND };
    const blended = interpolateValues(
      { h: neighbor.h, s, l },
      { h: neighbor.h, s: neighbor.s, l: neighbor.l },
      t * range,
    );
    return {
      h: blended.h,
      s: blended.s,
      l: l + sign * l * range * t * C.LM_SHADED_BLEND,
    };
  },

  [VariantStrategy.ATMOSPHERIC]: ({ h, s, l, range, t, sign }) => ({
    h: hslDrift(h, sign < 0 ? C.TARGET_H_ATMOSPHERIC : C.TARGET_H_ATMOSPHERIC_RIGHT, t * C.ATMOSPHERIC_DRIFT),
    l: l + sign * l * range * t * C.LM_ATMOSPHERIC,
    s: s * (sign < 0 ? C.ATMOSPHERIC_S_LEFT : C.ATMOSPHERIC_S_RIGHT),
  }),

  [VariantStrategy.PASTEL]: ({ s, l, range, t, sign }) =>
    sign < 0
      ? {
          l: Math.max(C.LO_PASTEL_SAT_FLOOR, l - 20 * range * t),
          s: Math.max(C.PASTEL_S_FLOOR, s - C.LO_PASTEL_SAT_DROP * range * t),
        }
      : {
          l: Math.min(C.PASTEL_L_CAP, l + (100 - l) * t),
          s: Math.max(C.PASTEL_S_FLOOR, s - C.SD_PASTEL_RIGHT * range * t),
        },

  [VariantStrategy.DEEP]: ({ s, l, range, t, sign }) => ({
    l: Math.max(C.LO_DEEP_L_FLOOR, l + sign * l * range * t * C.LM_DEEP),
    s: s + C.SD_DEEP * t,
  }),

  [VariantStrategy.ACID]: ({ h, l, s, range, t, sign }) => ({
    h: normalizeHue(h + sign * t * C.HD_ACID),
    l: l + sign * l * range * t,
    s: s + C.SD_ACID,
  }),

  [VariantStrategy.NEON]: ({ l, t, maxSat, sign }) =>
    sign < 0
      ? { l: Math.max(C.NEON_L_FLOOR, l - l * t * C.LM_NEON), s: maxSat }
      : { l: Math.min(C.NEON_L_CAP, l + (100 - l) * t), s: maxSat },

  [VariantStrategy.METALLIC]: ({ l, s, range, t, sign }) => ({
    l: sign < 0
      ? l - l * Math.sin(t * Math.PI / 2) * range
      : Math.min(100, l + (100 - l) * Math.sin(t * Math.PI / 2) * range * C.METALLIC_SINE_RANGE),
    s: Math.max(0, s - C.SD_TONES * t),
  }),

  [VariantStrategy.IRIDESCENT]: ({ h, s, l, range, t, sign }) => ({
    h: normalizeHue(h + sign * t * C.HD_IRIDESCENT * range),
    s: s + C.SD_IRIDESCENT,
    l: sign < 0
      ? Math.max(C.IRIDESCENT_L_FLOOR, l - 30 * t)
      : Math.min(95, l + 30 * t),
  }),

  [VariantStrategy.CLAY]: ({ h, s, l, range, t, sign }) => ({
    h: hslDrift(h, C.TARGET_H_CLAY, t * C.CLAY_DRIFT * range),
    s: Math.max(0, s - C.SD_CLAY_DROP * t),
    l: sign < 0
      ? Math.max(C.CLAY_L_FLOOR, l - l * range * t)
      : Math.min(90, l + (100 - l) * range * t),
  }),

  [VariantStrategy.GLOSSY]: ({ l, s, range, t, sign }) => {
    const eased = smoothstep(t);
    return {
      l: sign < 0
        ? Math.max(0, l - l * range * eased * C.LM_GLOSSY_LEFT)
        : Math.min(100, l + (100 - l) * range * eased * C.LM_GLOSSY_RIGHT),
      s: s + C.SD_GLOSSY * t,
    };
  },

  [VariantStrategy.X_RAY]: ({ l, range, t, sign }) => ({
    l: Math.max(0, Math.min(100, sign < 0
      ? 100 - l + t * 20 * range
      : 100 - l - t * 20 * range)),
  }),

  [VariantStrategy.CRYSTALLINE]: ({ l, s, range, t, sign }) => {
    const wave = Math.abs((t * 2) % 2 - 1);
    return {
      l: sign < 0
        ? Math.max(0, Math.min(100, l - 30 * wave * range))
        : Math.min(100, l + 30 * wave * range),
      s: sign < 0 ? s + C.SD_CRYSTALLINE * t : Math.max(0, s - C.SD_CRYSTALLINE_DROP * t),
    };
  },

  [VariantStrategy.RADIOACTIVE]: ({ l, s, h, range, t, maxSat, sign }) => ({
    l: sign < 0
      ? Math.max(0, Math.min(100, l - 40 * t * range))
      : Math.min(100, l + 40 * t * range),
    s: maxSat,
    h: normalizeHue(h + sign * t * C.HD_RADIOACTIVE),
  }),

  [VariantStrategy.HYPER]: ({ l, s, range, t, sign }) => ({
    l: Math.max(0, l + sign * l * range * t * C.LM_HYPER),
    s: s * C.SD_HYPER,
  }),

  [VariantStrategy.LUMINOUS]: ({ l, s, range, t, sign }) => ({
    l: sign < 0
      ? Math.max(C.LUMINOUS_L_FLOOR, l - 20 * t * range)
      : Math.min(C.LUMINOUS_L_CAP, l + (100 - l) * t * range),
    s: s + (sign < 0 ? C.SD_LUMINOUS : C.SD_LUMINOUS_RIGHT) * t,
  }),

  [VariantStrategy.VELVET]: ({ l, s, range, t, sign }) => ({
    l: sign < 0
      ? Math.max(C.VELVET_L_FLOOR, l - l * t * C.LM_VELVET * range)
      : Math.min(C.VELVET_L_CAP, l + 20 * t * range),
    s: Math.max(C.VELVET_S_FLOOR, s - C.SD_VELVET_DROP * t),
  }),

  [VariantStrategy.TOXIC]: ({ h, l, range, t, sign, maxSat }) => ({
    h: normalizeHue(h + sign * t * C.HD_TOXIC),
    l: sign < 0
      ? Math.max(C.TOXIC_L_FLOOR, l - 30 * t)
      : Math.min(C.TOXIC_L_CAP, l + 30 * t),
    s: maxSat,
  }),

  [VariantStrategy.VINTAGE]: ({ h, s, l, t, sign }) => ({
    h: hslDrift(h, C.TARGET_H_VINTAGE, t * C.VINTAGE_DRIFT),
    s: Math.max(C.VINTAGE_S_FLOOR, s - 30 * t),
    l: sign < 0
      ? Math.max(C.VINTAGE_L_FLOOR, l - 30 * t)
      : Math.min(C.VINTAGE_L_CAP, l + 20 * t),
  }),

  [VariantStrategy.GLACIAL]: ({ h, l, range, t, sign }) => ({
    h: hslDrift(h, C.TARGET_H_GLACIAL, t * C.GLACIAL_DRIFT),
    l: sign < 0 ? l + 10 * t : Math.min(C.GLACIAL_L_CAP, l + (100 - l) * t),
  }),

  [VariantStrategy.HEATWAVE]: ({ h, s, t, sign }) => ({
    h: hslDrift(h, C.TARGET_H_HEATWAVE, t * C.HEATWAVE_DRIFT),
    s: s + C.SD_HEATWAVE * t,
  }),

  [VariantStrategy.CINEMATIC]: ({ h, l, range, t, sign }) => ({
    h: hslDrift(h, sign < 0 ? C.TARGET_H_CINEMATIC : C.TARGET_H_CINEMATIC_RIGHT, t * C.CINEMATIC_DRIFT),
    l: sign < 0
      ? Math.max(C.CINEMATIC_L_FLOOR, l - l * t * C.LM_CINEMATIC * range)
      : Math.min(C.CINEMATIC_L_CAP, l + (100 - l) * t * 1.5),
  }),

  [VariantStrategy.MEMPHIS]: ({ l, t, sign }) => ({
    l: sign < 0
      ? (l > 50 ? Math.max(10, l - C.MEMPHIS_STEP * t) : Math.min(90, l + C.MEMPHIS_STEP * t))
      : (l > 50 ? Math.min(90, l + C.MEMPHIS_STEP * t) : Math.max(10, l - C.MEMPHIS_STEP * t)),
  }),

  [VariantStrategy.GLITCH]: ({ h, s, l, range, t, sign }) => {
    const segment = Math.floor(t * 3);
    const delta = segment % 2 === 0 ? 30 : -30;
    const flippedDelta = segment % 2 !== 0 ? 30 : -30;
    return {
      h: normalizeHue(h + (sign < 0 ? delta : flippedDelta) * range),
      l: sign < 0 ? Math.max(0, l - l * range * t) : Math.min(100, l + (100 - l) * range * t),
      s: Math.min(100, s + (segment % 2 === (sign < 0 ? 0 : 1) ? 20 : 0)),
    };
  },
};

const clampHsl = (hsl: { h: number; s: number; l: number }): HSL => ({
  h: normalizeHue(hsl.h),
  s: Math.max(0, Math.min(100, hsl.s)),
  l: Math.max(0, Math.min(100, hsl.l)),
});

const evaluateStrategy = (
  strategy: VariantStrategy,
  base: HSL,
  t: number,
  range: number,
  maxSat: number,
  sign: -1 | 1,
  neighbor: HSL | undefined,
): HSL => {
  const ctx: StrategyContext = { h: base.h, s: base.s, l: base.l, range, t, maxSat, sign, neighbor };
  const recipe = STRATEGIES[strategy];
  const result = recipe(ctx);
  return clampHsl({
    h: result.h ?? base.h,
    s: result.s ?? base.s,
    l: result.l ?? base.l,
  });
};

export const generateVariants = (
  baseHsl: HSL,
  count: number,
  contrast: number,
  strategy: VariantStrategy,
  space: ColorSpace,
  prevHsl?: HSL,
  nextHsl?: HSL,
): ColorStop[] => {
  const { h, s, l } = baseHsl;
  const range = contrast / 100;
  const steps = Math.max(0, Math.floor(count));

  const maxSat = maxSatForSpace(space);

  const variants: ColorStop[] = [];

  // --- LEFT SIDE (darken, sign = -1) ---
  for (let i = steps; i > 0; i -= 1) {
    const t = i / (steps + 1);
    const hsl = evaluateStrategy(strategy, baseHsl, t, range, maxSat, -1, prevHsl);
    variants.push(createColorStop(hsl.h, hsl.s, hsl.l, false, space));
  }

  // Base
  variants.push(createColorStop(h, s, l, true, space));

  // --- RIGHT SIDE (lighten, sign = +1) ---
  for (let i = 1; i <= steps; i += 1) {
    const t = i / (steps + 1);
    const hsl = evaluateStrategy(strategy, baseHsl, t, range, maxSat, 1, nextHsl);
    variants.push(createColorStop(hsl.h, hsl.s, hsl.l, false, space));
  }

  return variants;
};