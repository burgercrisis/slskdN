/**
 * Themed and per-parameter randomizers for the custom theme designer.
 *
 * Ported (and trimmed) from ChromaHarmony `hooks/useThemedRandomizers.ts` and
 * `components/controls/RandBtn.tsx`, adapted to the designer's config shape and
 * the two supported colour spaces (HSL + OkLCh). Every randomizer returns a
 * full, valid {@link CustomThemeConfig} so it can be fed straight back into the
 * designer; the WCAG guard still runs in `buildCustomTheme`, so a randomized
 * theme is auto-corrected before it is applied.
 *
 * A randomizer can be constrained by {@link RandomizerLocks} so a user can, for
 * example, pin the hue and saturation while randomizing everything else.
 */

import { HarmonyRule, maxSatForSpace, VariantStrategy, type ColorSpace, type HSL } from '../color';
import { CUSTOM_THEME_VERSION, type CustomThemeConfig } from './customTheme';

/** Channels that can be pinned while randomizing. */
export interface RandomizerLocks {
  hue: boolean;
  saturation: boolean;
  lightness: boolean;
}

/** No channels pinned: every randomizer is free to change the base colour. */
export const NO_LOCKS: RandomizerLocks = { hue: false, saturation: false, lightness: false };

/** A source of floats in [0, 1). Injectable so tests can be deterministic. */
export type RandomFn = () => number;

const HARMONY_RULES = Object.values(HarmonyRule);
const VARIANT_STRATEGIES = Object.values(VariantStrategy);
const COLOR_SPACES: ColorSpace[] = ['HSL', 'OkLCh'];

/** The curated randomizer styles, in menu order. `label` is an English i18n key. */
export type ThemedRandomizerId =
  | 'chaos'
  | 'cyberpunk'
  | 'cinematic'
  | 'pastel'
  | 'retro'
  | 'vivid'
  | 'earthy'
  | 'popart'
  | 'midnight'
  | 'psychedelic'
  | 'warm'
  | 'cool';

export interface ThemedRandomizerMeta {
  id: ThemedRandomizerId;
  label: string;
}

export const THEMED_RANDOMIZERS: ThemedRandomizerMeta[] = [
  { id: 'chaos', label: 'Chaos' },
  { id: 'cyberpunk', label: 'Cyberpunk' },
  { id: 'cinematic', label: 'Cinematic' },
  { id: 'pastel', label: 'Pastel' },
  { id: 'retro', label: 'Retro' },
  { id: 'vivid', label: 'Vivid' },
  { id: 'earthy', label: 'Earthy' },
  { id: 'popart', label: 'Pop Art' },
  { id: 'midnight', label: 'Midnight' },
  { id: 'psychedelic', label: 'Psychedelic' },
  { id: 'warm', label: 'Warm' },
  { id: 'cool', label: 'Cool' },
];

const pick = <T>(rng: RandomFn, list: readonly T[]): T => list[Math.floor(rng() * list.length)];

const range = (rng: RandomFn, min: number, max: number): number => min + rng() * (max - min);

const round = (value: number): number => Math.round(value);

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

/** Apply locks to a candidate base colour, clamping saturation to the active space. */
const applyLocks = (
  base: HSL,
  next: HSL,
  locks: RandomizerLocks,
  maxSat: number,
): HSL => ({
  h: locks.hue ? base.h : ((next.h % 360) + 360) % 360,
  s: clamp(locks.saturation ? base.s : next.s, 0, maxSat),
  l: clamp(locks.lightness ? base.l : next.l, 0, 100),
});

interface ThemedPatch {
  baseColor: HSL;
  harmonyRule: HarmonyRule;
  variantStrategy: VariantStrategy;
  angle: number;
  contrast: number;
  colorSpace?: ColorSpace;
}

const applyThemed = (
  config: CustomThemeConfig,
  locks: RandomizerLocks,
  patch: ThemedPatch,
): CustomThemeConfig => {
  const colorSpace = patch.colorSpace ?? config.colorSpace;
  return {
    ...config,
    version: CUSTOM_THEME_VERSION,
    baseColor: applyLocks(config.baseColor, patch.baseColor, locks, maxSatForSpace(colorSpace)),
    harmonyRule: patch.harmonyRule,
    variantStrategy: patch.variantStrategy,
    angle: clamp(round(patch.angle), 0, 180),
    contrast: clamp(round(patch.contrast), 10, 100),
    variantCount: 5,
    colorSpace,
  };
};

/**
 * Randomize every parameter. The base colour is picked in a mid, usable range so
 * the WCAG guard rarely has to work hard; locks preserve the pinned channels.
 */
export const randomizeFull = (
  config: CustomThemeConfig,
  locks: RandomizerLocks = NO_LOCKS,
  rng: RandomFn = Math.random,
): CustomThemeConfig => {
  const maxSat = maxSatForSpace(config.colorSpace);
  const nextBase: HSL = {
    h: round(range(rng, 0, 360)),
    s: round(range(rng, maxSat * 0.4, maxSat)),
    l: round(range(rng, 35, 70)),
  };

  return {
    ...config,
    version: CUSTOM_THEME_VERSION,
    baseColor: applyLocks(config.baseColor, nextBase, locks, maxSat),
    harmonyRule: pick(rng, HARMONY_RULES),
    angle: round(range(rng, 0, 180)),
    contrast: round(range(rng, 10, 100)),
    variantStrategy: pick(rng, VARIANT_STRATEGIES),
    variantCount: 5,
  };
};

/**
 * Apply a curated, named randomizer. Each style targets a recognisable mood
 * (e.g. Pastel, Cyberpunk) by constraining hue/saturation/lightness ranges and
 * biasing the harmony rule and variant strategy.
 */
export const randomizeThemed = (
  config: CustomThemeConfig,
  id: ThemedRandomizerId,
  locks: RandomizerLocks = NO_LOCKS,
  rng: RandomFn = Math.random,
): CustomThemeConfig => {
  switch (id) {
    case 'chaos': {
      // Chaos also randomizes the colour space; randomize within that space so
      // saturation stays in range and locks remain valid.
      const colorSpace = pick(rng, COLOR_SPACES);
      return randomizeFull({ ...config, colorSpace }, locks, rng);
    }

    case 'cyberpunk':
      return applyThemed(config, locks, {
        baseColor: { h: round(range(rng, 0, 360)), s: round(range(rng, 70, 100)), l: round(range(rng, 30, 60)) },
        harmonyRule: pick(rng, [HarmonyRule.SYNTHWAVE, HarmonyRule.HARD_CLASH, HarmonyRule.TETRADIC, HarmonyRule.ANALOGOUS_CLASH]),
        variantStrategy: pick(rng, [VariantStrategy.NEON, VariantStrategy.ACID, VariantStrategy.GLITCH, VariantStrategy.HYPER]),
        angle: range(rng, 30, 90),
        contrast: range(rng, 80, 100),
      });

    case 'cinematic': {
      const hue = rng() > 0.5 ? range(rng, 20, 50) : range(rng, 190, 220);
      return applyThemed(config, locks, {
        baseColor: { h: round(rng() < 0.3 ? hue : range(rng, 0, 360)), s: round(range(rng, 20, 60)), l: round(range(rng, 20, 60)) },
        harmonyRule: pick(rng, [HarmonyRule.COMPLEMENTARY, HarmonyRule.COMPOUND, HarmonyRule.SPLIT_COMPLEMENTARY]),
        variantStrategy: pick(rng, [VariantStrategy.CINEMATIC, VariantStrategy.VELVET, VariantStrategy.DEEP, VariantStrategy.ATMOSPHERIC]),
        angle: range(rng, 10, 60),
        contrast: range(rng, 40, 80),
      });
    }

    case 'pastel':
      return applyThemed(config, locks, {
        baseColor: { h: round(range(rng, 0, 360)), s: round(range(rng, 15, 60)), l: round(range(rng, 65, 85)) },
        harmonyRule: pick(rng, [HarmonyRule.ANALOGOUS, HarmonyRule.TRIADIC, HarmonyRule.SPLIT_COMPLEMENTARY, HarmonyRule.SIX_TONE]),
        variantStrategy: pick(rng, [VariantStrategy.PASTEL, VariantStrategy.LUMINOUS, VariantStrategy.GLACIAL]),
        angle: range(rng, 20, 60),
        contrast: range(rng, 20, 50),
      });

    case 'retro':
      return applyThemed(config, locks, {
        baseColor: { h: round(range(rng, 0, 360)), s: round(range(rng, 20, 70)), l: round(range(rng, 40, 80)) },
        harmonyRule: pick(rng, [HarmonyRule.NATURAL, HarmonyRule.ANALOGOUS, HarmonyRule.DOUBLE_ANALOGOUS, HarmonyRule.SPLIT_COMPLEMENTARY]),
        variantStrategy: pick(rng, [VariantStrategy.VINTAGE, VariantStrategy.CLAY, VariantStrategy.TONES]),
        angle: range(rng, 15, 60),
        contrast: range(rng, 30, 70),
      });

    case 'vivid':
      return applyThemed(config, locks, {
        baseColor: { h: round(range(rng, 0, 360)), s: round(range(rng, 80, 100)), l: 50 },
        harmonyRule: pick(rng, [HarmonyRule.TRIADIC, HarmonyRule.SQUARE, HarmonyRule.PENTAGRAM, HarmonyRule.ACCENTED_ANALOGOUS]),
        variantStrategy: pick(rng, [VariantStrategy.VIBRANT, VariantStrategy.HYPER, VariantStrategy.IRIDESCENT, VariantStrategy.MEMPHIS]),
        angle: range(rng, 30, 120),
        contrast: range(rng, 90, 100),
      });

    case 'earthy': {
      const hueBase = rng();
      const h = hueBase < 0.5 ? range(rng, 25, 60) : hueBase < 0.85 ? range(rng, 75, 140) : range(rng, 190, 230);
      return applyThemed(config, locks, {
        baseColor: { h: round(h), s: round(range(rng, 10, 50)), l: round(range(rng, 25, 60)) },
        harmonyRule: rng() > 0.5 ? HarmonyRule.NATURAL : HarmonyRule.ANALOGOUS,
        variantStrategy: rng() > 0.5 ? VariantStrategy.CLAY : VariantStrategy.TONES,
        angle: range(rng, 10, 40),
        contrast: range(rng, 30, 60),
      });
    }

    case 'popart': {
      const primaries = [0, 60, 120, 180, 240, 300, 330];
      return applyThemed(config, locks, {
        baseColor: { h: round(pick(rng, primaries) + range(rng, -10, 10)), s: round(range(rng, 70, 100)), l: round(range(rng, 50, 60)) },
        harmonyRule: pick(rng, [HarmonyRule.TRIADIC, HarmonyRule.SQUARE, HarmonyRule.CLASH_COMPLEMENTARY, HarmonyRule.HARD_CLASH]),
        variantStrategy: VariantStrategy.MEMPHIS,
        angle: range(rng, 45, 135),
        contrast: range(rng, 85, 100),
      });
    }

    case 'midnight':
      return applyThemed(config, locks, {
        baseColor: { h: round(range(rng, 0, 360)), s: round(range(rng, 40, 80)), l: round(range(rng, 8, 23)) },
        harmonyRule: pick(rng, [HarmonyRule.MONOCHROMATIC, HarmonyRule.SHADES, HarmonyRule.ANALOGOUS, HarmonyRule.COMPOUND]),
        variantStrategy: pick(rng, [VariantStrategy.VELVET, VariantStrategy.DEEP, VariantStrategy.SHADED_BLEND, VariantStrategy.ATMOSPHERIC]),
        angle: range(rng, 15, 60),
        contrast: range(rng, 40, 80),
      });

    case 'psychedelic':
      return applyThemed(config, locks, {
        baseColor: { h: round(range(rng, 0, 360)), s: round(range(rng, 60, 100)), l: round(range(rng, 40, 70)) },
        harmonyRule: pick(rng, [HarmonyRule.FULL_SPECTRUM, HarmonyRule.DOUBLE_SPLIT_COMPLEMENTARY, HarmonyRule.PENTAGRAM, HarmonyRule.HARD_CLASH]),
        variantStrategy: pick(rng, [VariantStrategy.ACID, VariantStrategy.GLITCH, VariantStrategy.RADIOACTIVE, VariantStrategy.HYPER]),
        angle: range(rng, 60, 180),
        contrast: range(rng, 90, 100),
      });

    case 'warm':
      return applyThemed(config, locks, {
        baseColor: { h: round(rng() < 0.5 ? range(rng, 0, 60) : range(rng, 300, 360)), s: round(range(rng, 50, 100)), l: round(range(rng, 40, 80)) },
        harmonyRule: HarmonyRule.ANALOGOUS,
        variantStrategy: pick(rng, [VariantStrategy.TINTS_SHADES, VariantStrategy.VINTAGE, VariantStrategy.HEATWAVE]),
        angle: range(rng, 20, 50),
        contrast: range(rng, 40, 80),
      });

    case 'cool':
      return applyThemed(config, locks, {
        baseColor: { h: round(range(rng, 150, 270)), s: round(range(rng, 30, 80)), l: round(range(rng, 30, 80)) },
        harmonyRule: HarmonyRule.ANALOGOUS,
        variantStrategy: pick(rng, [VariantStrategy.TINTS_SHADES, VariantStrategy.GLACIAL, VariantStrategy.METALLIC]),
        angle: range(rng, 20, 50),
        contrast: range(rng, 40, 80),
      });

    default:
      // Unknown id (e.g. a stale persisted value): fall back to a full randomize.
      return randomizeFull(config, locks, rng);
  }
};

/** A single parameter that can be randomized on its own. */
export type RandomParameter =
  | 'hue'
  | 'saturation'
  | 'lightness'
  | 'harmony'
  | 'strategy'
  | 'angle'
  | 'contrast';

/**
 * Randomize exactly one parameter, leaving the rest of the config untouched.
 * A locked base-colour channel makes its randomizer a no-op (returns the same
 * config reference) so callers can skip redundant work.
 */
export const randomizeParameter = (
  config: CustomThemeConfig,
  param: RandomParameter,
  locks: RandomizerLocks = NO_LOCKS,
  rng: RandomFn = Math.random,
): CustomThemeConfig => {
  const maxSat = maxSatForSpace(config.colorSpace);
  const base = config.baseColor;

  switch (param) {
    case 'hue':
      return locks.hue ? config : { ...config, baseColor: { ...base, h: round(range(rng, 0, 360)) % 360 } };
    case 'saturation':
      return locks.saturation ? config : { ...config, baseColor: { ...base, s: round(range(rng, 0, maxSat)) } };
    case 'lightness':
      return locks.lightness ? config : { ...config, baseColor: { ...base, l: round(range(rng, 0, 100)) } };
    case 'harmony':
      return { ...config, harmonyRule: pick(rng, HARMONY_RULES) };
    case 'strategy':
      return { ...config, variantStrategy: pick(rng, VARIANT_STRATEGIES) };
    case 'angle':
      return { ...config, angle: round(range(rng, 0, 180)) };
    case 'contrast':
      return { ...config, contrast: round(range(rng, 10, 100)) };
  }
};