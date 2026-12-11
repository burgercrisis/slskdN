/**
 * Colour-space converters (pure, dependency-free).
 *
 * Ported from ChromaHarmony `utils/color/converters.ts`, trimmed to the two
 * supported spaces. HSL<->sRGB and OkLCh<->sRGB are implemented directly with
 * the standard formulas so no external colour library is required (keeps the
 * bundle small and passes `check:bundle`).
 */

import type { HSL, RGB } from './types';

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));

const clamp255 = (value: number): number => Math.max(0, Math.min(255, Math.round(value)));

/** sRGB channel (0-1) -> linear-light channel (0-1). */
const srgbToLinear = (channel: number): number => {
  const c = clamp01(channel);
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

/** Linear-light channel (0-1) -> sRGB channel (0-1). */
const linearToSrgb = (channel: number): number => {
  const c = channel;
  return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
};

const rgbToHex = (r: number, g: number, b: number): string => {
  const toHex = (value: number) => clamp255(value).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
};

export { rgbToHex };

export const normalizeHue = (h: number): number => ((h % 360) + 360) % 360;

/* ------------------------------------------------------------------ */
/*  HSL <-> sRGB                                                       */
/* ------------------------------------------------------------------ */

export const hslToRgb = (h: number, s: number, l: number): RGB => {
  const hue = normalizeHue(h);
  const sat = Math.max(0, Math.min(100, s)) / 100;
  const light = Math.max(0, Math.min(100, l)) / 100;

  const chroma = (1 - Math.abs(2 * light - 1)) * sat;
  const x = chroma * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = light - chroma / 2;

  let rp = 0;
  let gp = 0;
  let bp = 0;
  if (hue < 60) [rp, gp, bp] = [chroma, x, 0];
  else if (hue < 120) [rp, gp, bp] = [x, chroma, 0];
  else if (hue < 180) [rp, gp, bp] = [0, chroma, x];
  else if (hue < 240) [rp, gp, bp] = [0, x, chroma];
  else if (hue < 300) [rp, gp, bp] = [x, 0, chroma];
  else [rp, gp, bp] = [chroma, 0, x];

  return {
    r: clamp255((rp + m) * 255),
    g: clamp255((gp + m) * 255),
    b: clamp255((bp + m) * 255),
  };
};

export const rgbToHsl = (r: number, g: number, b: number): HSL => {
  const rn = clamp01(r / 255);
  const gn = clamp01(g / 255);
  const bn = clamp01(b / 255);
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  const l = (max + min) / 2;

  let h = 0;
  if (delta !== 0) {
    if (max === rn) h = 60 * (((gn - bn) / delta) % 6);
    else if (max === gn) h = 60 * ((bn - rn) / delta + 2);
    else h = 60 * ((rn - gn) / delta + 4);
  }
  const s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));

  return { h: normalizeHue(h), s: s * 100, l: l * 100 };
};

export const hslToHex = (h: number, s: number, l: number): string => {
  const { r, g, b } = hslToRgb(h, s, l);
  return rgbToHex(r, g, b);
};

export const hexToRgb = (hex: string): RGB => {
  const normalized = hex.replace('#', '');
  // Reject non-hex characters anywhere (including ignored alpha digits) rather than
  // partially parsing them (parseInt stops at the first invalid character).
  if (!/^[0-9a-fA-F]+$/.test(normalized)) return { r: 0, g: 0, b: 0 };
  let full: string;
  if (normalized.length === 3 || normalized.length === 4) {
    // #RGB / #RGBA — expand each nibble, ignore alpha.
    full = normalized.slice(0, 3).split('').map((c) => c + c).join('');
  } else if (normalized.length === 6) {
    full = normalized;
  } else if (normalized.length === 8) {
    // #RRGGBBAA — ignore alpha.
    full = normalized.slice(0, 6);
  } else {
    // Reject malformed lengths (e.g. 5/7) rather than silently zero-padding.
    return { r: 0, g: 0, b: 0 };
  }
  // Reject non-hex characters rather than partially parsing them (parseInt stops
  // at the first invalid character and would otherwise yield a plausible colour).
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return { r: 0, g: 0, b: 0 };
  const int = parseInt(full, 16);
  return {
    r: (int >> 16) & 255,
    g: (int >> 8) & 255,
    b: int & 255,
  };
};

export const hexToHsl = (hex: string): HSL => {
  const { r, g, b } = hexToRgb(hex);
  return rgbToHsl(r, g, b);
};

/* ------------------------------------------------------------------ */
/*  OkLCh <-> sRGB                                                     */
/*                                                                     */
/*  OkLab / OkLCh (Björn Ottosson, 2020). Matrices and the cube-root    */
/*  nonlinearity follow the reference implementation.                  */
/* ------------------------------------------------------------------ */

interface Lab {
  L: number;
  a: number;
  b: number;
}

const oklabToLinearSrgb = (lab: Lab): RGB => {
  const lRoot = lab.L + 0.3963377774 * lab.a + 0.2158037573 * lab.b;
  const mRoot = lab.L - 0.1055613458 * lab.a - 0.0638541728 * lab.b;
  const sRoot = lab.L - 0.0894841775 * lab.a - 1.291485548 * lab.b;

  const l = lRoot ** 3;
  const m = mRoot ** 3;
  const s = sRoot ** 3;

  return {
    r: 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    g: -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    b: -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  };
};

const linearSrgbToOklab = (rgb: RGB): Lab => {
  const r = srgbToLinear(rgb.r / 255);
  const g = srgbToLinear(rgb.g / 255);
  const b = srgbToLinear(rgb.b / 255);

  const l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b;
  const m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b;
  const s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b;

  const lRoot = Math.cbrt(l);
  const mRoot = Math.cbrt(m);
  const sRoot = Math.cbrt(s);

  return {
    L: 0.2104542553 * lRoot + 0.793617785 * mRoot - 0.0040720468 * sRoot,
    a: 1.9779984951 * lRoot - 2.428592205 * mRoot + 0.4505937099 * sRoot,
    b: 0.0259040371 * lRoot + 0.7827717662 * mRoot - 0.808675766 * sRoot,
  };
};

/**
 * Convert an OkLCh triple (L 0-100, C 0-~150, h degrees) to sRGB, gamut-mapping
 * by reducing chroma until the colour is inside sRGB. Returns 0-255 channels.
 */
export const okLchToRgb = (l: number, c: number, h: number): RGB => {
  const L = Math.max(0, Math.min(100, l)) / 100;
  const C = Math.max(0, c);
  const rad = (normalizeHue(h) * Math.PI) / 180;

  const toLab = (chroma: number): Lab => ({
    L,
    a: chroma * Math.cos(rad),
    b: chroma * Math.sin(rad),
  });

  const inGamut = (rgb: RGB): boolean =>
    rgb.r >= -0.5 && rgb.r <= 255.5 &&
    rgb.g >= -0.5 && rgb.g <= 255.5 &&
    rgb.b >= -0.5 && rgb.b <= 255.5;

  let chroma = C;
  let linear = oklabToLinearSrgb(toLab(chroma));
  let rgb: RGB = {
    r: linear.r * 255,
    g: linear.g * 255,
    b: linear.b * 255,
  };

  // Reduce chroma until in gamut (bounded).
  const step = Math.max(0.5, C / 32);
  for (let i = 0; !inGamut(rgb) && chroma > 0 && i < 64; i += 1) {
    chroma = Math.max(0, chroma - step);
    linear = oklabToLinearSrgb(toLab(chroma));
    rgb = { r: linear.r * 255, g: linear.g * 255, b: linear.b * 255 };
  }

  // Gamma-encode and clamp.
  return {
    r: clamp255(linearToSrgb(clamp01(rgb.r / 255)) * 255),
    g: clamp255(linearToSrgb(clamp01(rgb.g / 255)) * 255),
    b: clamp255(linearToSrgb(clamp01(rgb.b / 255)) * 255),
  };
};

export const rgbToOklch = (r: number, g: number, b: number): { l: number; c: number; h: number } => {
  const lab = linearSrgbToOklab({ r, g, b });
  const c = Math.sqrt(lab.a ** 2 + lab.b ** 2);
  let h = (Math.atan2(lab.b, lab.a) * 180) / Math.PI;
  if (h < 0) h += 360;
  return { l: lab.L * 100, c, h };
};

export const okLchToHex = (l: number, c: number, h: number): string => {
  const { r, g, b } = okLchToRgb(l, c, h);
  return rgbToHex(r, g, b);
};

export const hexToOkLch = (hex: string): { l: number; c: number; h: number } => {
  const { r, g, b } = hexToRgb(hex);
  return rgbToOklch(r, g, b);
};

/**
 * Produce an sRGB hex colour for a normalised cylindrical input in the given
 * space. `s` is saturation (HSL, 0-100) or chroma (OkLCh, 0-150).
 */
export const toHexForSpace = (space: 'HSL' | 'OkLCh', h: number, s: number, l: number): string =>
  space === 'OkLCh' ? okLchToHex(l, s, h) : hslToHex(h, Math.min(100, s), l);