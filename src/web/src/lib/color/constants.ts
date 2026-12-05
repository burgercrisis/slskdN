/**
 * Shared constants for the colour utilities.
 *
 * Ported from ChromaHarmony `utils/color/constants.ts`, trimmed to the two
 * supported spaces (HSL + OkLCh). The dev-only `warnColorFailure` logger is
 * dropped; conversions fall back to safe values silently.
 */

import type { ColorSpace } from './types';

/** Maximum chroma used for perceptual/extended colour spaces (OkLCh). */
export const EXTENDED_MAX_SAT = 150;

/** Maximum saturation for standard cylindrical spaces (HSL). */
export const STANDARD_MAX_SAT = 100;

/** Extended cylindrical spaces whose chroma axis can exceed 0-100. */
export const isExtendedSpace = (space: ColorSpace): boolean => space === 'OkLCh';

/** Returns the maximum saturation/chroma allowed for a given colour space. */
export const maxSatForSpace = (space: ColorSpace): number =>
  isExtendedSpace(space) ? EXTENDED_MAX_SAT : STANDARD_MAX_SAT;