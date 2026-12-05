/**
 * Shared colour types for the custom theme designer.
 *
 * Ported (and trimmed) from ChromaHarmony `types.ts`. Only the pieces needed by
 * the theme designer are kept: HSL/RGB primitives, the two supported colour
 * spaces (HSL + OkLCh), harmony rules, variant strategies and the palette
 * group / colour stop shapes produced by the pure colour math.
 */

export interface HSL {
  /** Hue, 0-360 degrees. */
  h: number;
  /** Saturation, 0-100 percent. */
  s: number;
  /** Lightness, 0-100 percent. */
  l: number;
}

export interface RGB {
  r: number;
  g: number;
  b: number;
}

/** Colour spaces supported by the trimmed port. */
export type ColorSpace = 'HSL' | 'OkLCh';

export enum HarmonyRule {
  MONOCHROMATIC = 'Monochromatic (1)',
  ANALOGOUS = 'Analogous (3)',
  ACCENTED_ANALOGOUS = 'Accented Analogous (4)',
  COMPLEMENTARY = 'Complementary (2)',
  SPLIT_COMPLEMENTARY = 'Split Complementary (3)',
  DOUBLE_SPLIT_COMPLEMENTARY = 'Double Split Complementary (5)',
  TRIADIC = 'Triadic (3)',
  TETRADIC = 'Tetradic (4)',
  SQUARE = 'Square (4)',
  COMPOUND = 'Compound (3)',
  SHADES = 'Shades (1)',
  SIX_TONE = 'Six Tone (6)',
  GOLDEN = 'Golden Ratio (4)',
  NATURAL = 'Natural (3)',
  VIVID_PASTEL = 'Vivid & Pastel (3)',
  PENTAGRAM = 'Pentagram (5)',
  HARD_CLASH = 'Hard Clash (3)',
  DOUBLE_ANALOGOUS = 'Double Analogous (4)',
  FULL_SPECTRUM = 'Full Spectrum (8)',
  CLASH_COMPLEMENTARY = 'Clash Complementary (3)',
  SYNTHWAVE = 'Synthwave (3)',
  ANALOGOUS_CLASH = 'Analogous Clash (3)',
}

export enum VariantStrategy {
  TINTS_SHADES = 'Tints & Shades',
  TONES = 'Tones',
  BLEND = 'Harmonic Blend',
  VIBRANT = 'Vibrant',
  SHADED_BLEND = 'Shaded Blend',
  ATMOSPHERIC = 'Atmospheric',
  PASTEL = 'Pastel',
  DEEP = 'Deep & Rich',
  ACID = 'Acid Shift',
  NEON = 'Neon Glow',
  METALLIC = 'Metallic',
  IRIDESCENT = 'Iridescent',
  CLAY = 'Clay (Earthy)',
  GLOSSY = 'Glossy (High Contrast)',
  X_RAY = 'X-Ray (Inverted)',
  CRYSTALLINE = 'Crystalline (Zig-Zag)',
  RADIOACTIVE = 'Radioactive (Glow)',
  HYPER = 'Hyper (Oversaturated)',
  LUMINOUS = 'Luminous (Bright)',
  VELVET = 'Velvet (Dark)',
  TOXIC = 'Toxic (High Sat)',
  VINTAGE = 'Vintage (Warm)',
  GLACIAL = 'Glacial (Cool)',
  HEATWAVE = 'Heatwave (Warm)',
  CINEMATIC = 'Cinematic (Teal/Orange)',
  MEMPHIS = 'Memphis (Pop Art)',
  GLITCH = 'Glitch (Digital)',
}

export interface ColorStop {
  /** Always standard HSL for compatibility. */
  hsl: HSL;
  /** Always sRGB hex for inputs. */
  hex: string;
  /** sRGB hex display string (kept for parity with the donor shape). */
  displayString: string;
  isBase?: boolean;
  /** Cylindrical coordinates for the active space (used by the wheel). */
  coords?: {
    l: number;
    c: number;
    h: number;
  };
}

export interface PaletteGroup {
  base: ColorStop;
  variants: ColorStop[];
}

export interface PaletteConfig {
  baseColor: HSL;
  harmonyRule: HarmonyRule;
  angle: number;
  variantCount: number;
  contrast: number;
  variantStrategy: VariantStrategy;
  colorSpace: ColorSpace;
}