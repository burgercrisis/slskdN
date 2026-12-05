/**
 * Public surface of the ported colour-math library.
 */

export type {
  ColorSpace,
  ColorStop,
  HSL,
  PaletteConfig,
  PaletteGroup,
  RGB,
} from './types';
export { HarmonyRule, VariantStrategy } from './types';

export {
  EXTENDED_MAX_SAT,
  STANDARD_MAX_SAT,
  isExtendedSpace,
  maxSatForSpace,
} from './constants';

export {
  hexToHsl,
  hexToOkLch,
  hexToRgb,
  hslToHex,
  hslToRgb,
  normalizeHue,
  okLchToHex,
  okLchToRgb,
  rgbToHex,
  rgbToHsl,
  rgbToOklch,
  toHexForSpace,
} from './converters';

export { createColorStop, interpolateValues } from './core';
export { generateHarmony } from './harmonies';
export { generateVariants } from './variants';
export {
  CENTER,
  diskToSquare,
  INNER_DIAL_RADIUS,
  OUTER_RADIUS,
  squareToDisk,
  WHEEL_SIZE,
  WHEEL_THICKNESS,
  getPosition,
  getPositionForSpace,
} from './geometry';

export {
  adjustLightnessForContrast,
  contrastRatio,
  guardScales,
  hexToScale,
  relativeLuminance,
  scaleToHex,
  srgbToLinear,
} from './wcag';
export type {
  ContrastAdjustment,
  ContrastPairRequirement,
  ContrastReportEntry,
  GuardResult,
  Scales,
} from './wcag';