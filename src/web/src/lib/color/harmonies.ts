/**
 * Harmony rule engine.
 *
 * Ported verbatim from ChromaHarmony `utils/color/harmonies.ts` (pure functions,
 * depends only on core/variants/constants).
 */

import type { ColorSpace, HSL, PaletteGroup } from './types';
import { HarmonyRule, VariantStrategy } from './types';
import { createColorStop, normalizeHue } from './core';
import { generateVariants } from './variants';
import { maxSatForSpace } from './constants';

interface HarmonyStep {
  hOffset: number;
  sOffset?: number;
  lOffset?: number;
}

export const generateHarmony = (
  base: HSL,
  rule: HarmonyRule,
  spread = 30,
  variantCount = 2,
  contrast = 50,
  strategy: VariantStrategy = VariantStrategy.TINTS_SHADES,
  space: ColorSpace = 'HSL',
): PaletteGroup[] => {
  const { h, s, l } = base;
  let steps: HarmonyStep[] = [];
  const angle = spread;

  switch (rule) {
    case HarmonyRule.MONOCHROMATIC: steps = [{ hOffset: 0 }]; break;
    case HarmonyRule.ANALOGOUS: steps = [{ hOffset: -angle }, { hOffset: 0 }, { hOffset: angle }]; break;
    case HarmonyRule.ACCENTED_ANALOGOUS: steps = [{ hOffset: -angle }, { hOffset: 0 }, { hOffset: angle }, { hOffset: 180 }]; break;
    case HarmonyRule.NATURAL: steps = [{ hOffset: -angle, sOffset: 15, lOffset: -15 }, { hOffset: 0 }, { hOffset: angle, sOffset: -10, lOffset: 15 }]; break;
    case HarmonyRule.COMPLEMENTARY: steps = [{ hOffset: 0 }, { hOffset: 180 }]; break;
    case HarmonyRule.SPLIT_COMPLEMENTARY: steps = [{ hOffset: 180 - angle }, { hOffset: 0 }, { hOffset: 180 + angle }]; break;
    case HarmonyRule.TRIADIC: steps = [{ hOffset: 0 }, { hOffset: 120 }, { hOffset: 240 }]; break;
    case HarmonyRule.TETRADIC: steps = [{ hOffset: 0 }, { hOffset: angle }, { hOffset: 180 }, { hOffset: 180 + angle }]; break;
    case HarmonyRule.SQUARE: steps = [{ hOffset: 0 }, { hOffset: 90 }, { hOffset: 180 }, { hOffset: 270 }]; break;
    case HarmonyRule.DOUBLE_SPLIT_COMPLEMENTARY: steps = [{ hOffset: -angle }, { hOffset: 0 }, { hOffset: angle }, { hOffset: 180 - angle }, { hOffset: 180 + angle }]; break;
    case HarmonyRule.SIX_TONE: steps = [0, angle, angle * 2, angle * 3, angle * 4, angle * 5].map((deg) => ({ hOffset: deg })); break;
    case HarmonyRule.COMPOUND: steps = [{ hOffset: 0 }, { hOffset: angle }, { hOffset: 180 - angle }]; break;
    case HarmonyRule.SHADES: steps = [{ hOffset: 0 }]; break;
    case HarmonyRule.GOLDEN: steps = [{ hOffset: 0 }, { hOffset: 137.5 }, { hOffset: 275 }, { hOffset: 412.5 }]; break;
    case HarmonyRule.VIVID_PASTEL: steps = [{ hOffset: 0 }, { hOffset: 180 - angle, sOffset: -40, lOffset: 25 }, { hOffset: 180 + angle, sOffset: -40, lOffset: 25 }]; break;
    case HarmonyRule.PENTAGRAM: steps = [0, angle, angle * 2, angle * 3, angle * 4].map((deg) => ({ hOffset: deg })); break;
    case HarmonyRule.HARD_CLASH: steps = [{ hOffset: 0 }, { hOffset: 90 }, { hOffset: 180 + angle }]; break;
    case HarmonyRule.DOUBLE_ANALOGOUS: steps = [{ hOffset: 0 }, { hOffset: angle }, { hOffset: 120 }, { hOffset: 120 + angle }]; break;
    case HarmonyRule.FULL_SPECTRUM: steps = Array.from({ length: 8 }, (_, i) => ({ hOffset: i * angle })); break;
    case HarmonyRule.CLASH_COMPLEMENTARY: steps = [{ hOffset: 0 }, { hOffset: angle }, { hOffset: 180 }]; break;
    case HarmonyRule.SYNTHWAVE: steps = [{ hOffset: 0 }, { hOffset: 180 }, { hOffset: 180 + angle }]; break;
    case HarmonyRule.ANALOGOUS_CLASH: steps = [{ hOffset: 0 }, { hOffset: angle }, { hOffset: angle * 3 }]; break;
    default: steps = [{ hOffset: 0 }];
  }

  const bases: HSL[] = steps.map((step) => {
    const newH = normalizeHue(h + step.hOffset);
    const rawS = s + (step.sOffset || 0);
    const maxS = maxSatForSpace(space);

    const newS = Math.max(0, Math.min(maxS, rawS));
    const newL = Math.max(0, Math.min(100, l + (step.lOffset || 0)));
    return { h: newH, s: newS, l: newL };
  });

  return bases.map((currentBase, idx) => {
    const prevBase = bases[idx === 0 ? bases.length - 1 : idx - 1];
    const nextBase = bases[(idx + 1) % bases.length];
    const isMainBase = idx === steps.findIndex((s) => s.hOffset === 0 && !s.sOffset && !s.lOffset);

    return {
      base: createColorStop(currentBase.h, currentBase.s, currentBase.l, isMainBase, space),
      variants: generateVariants(currentBase, variantCount, contrast, strategy, space, prevBase, nextBase),
    };
  });
};