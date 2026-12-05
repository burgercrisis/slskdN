/**
 * Core colour-stop factory and interpolation helpers.
 *
 * Ported from ChromaHarmony `utils/color/core.ts`, trimmed to HSL + OkLCh.
 */

import type { ColorSpace, ColorStop, HSL } from './types';
import { hexToHsl, normalizeHue, toHexForSpace } from './converters';

export { normalizeHue };

/**
 * Build a colour stop from a normalised cylindrical input.
 *
 * @param h hue (0-360)
 * @param s saturation (HSL) or chroma (OkLCh)
 * @param l lightness (0-100)
 * @param isBase marks the harmony's main base colour
 * @param space active colour space
 */
export const createColorStop = (
  h: number,
  s: number,
  l: number,
  isBase = false,
  space: ColorSpace = 'HSL',
): ColorStop => {
  const nh = normalizeHue(h);
  const ns = Math.max(0, s);
  const nl = Math.max(0, Math.min(100, l));
  const hex = toHexForSpace(space, nh, ns, nl);

  return {
    hsl: hexToHsl(hex),
    hex,
    displayString: hex,
    isBase,
    coords: { l: nl, c: ns, h: nh },
  };
};

/** Interpolate between two HSL triples along the shortest hue path. */
export const interpolateValues = (start: HSL, end: HSL, t: number): HSL => {
  let dH = end.h - start.h;
  if (dH > 180) dH -= 360;
  else if (dH < -180) dH += 360;

  return {
    h: start.h + dH * t,
    s: start.s + (end.s - start.s) * t,
    l: start.l + (end.l - start.l) * t,
  };
};