/**
 * Colour-wheel geometry.
 *
 * Ported from ChromaHarmony `components/color-wheel/colorWheelGeometry.ts`,
 * trimmed to the two supported spaces.
 */

import { maxSatForSpace } from './constants';
import type { ColorSpace } from './types';

export const WHEEL_SIZE = 300;
export const CENTER = WHEEL_SIZE / 2;
export const OUTER_RADIUS = 150;
export const INNER_DIAL_RADIUS = 62;
export const WHEEL_THICKNESS = OUTER_RADIUS - INNER_DIAL_RADIUS;

/** Map a cylindrical (h, s) coordinate to a wheel position. */
export const getPosition = (h: number, s: number, maxSat: number): { x: number; y: number } => {
  const rad = ((h - 90) * Math.PI) / 180;
  const normS = Math.min(1, Math.max(0, s / maxSat));
  const r = INNER_DIAL_RADIUS + normS * (OUTER_RADIUS - INNER_DIAL_RADIUS);
  return {
    x: CENTER + r * Math.cos(rad),
    y: CENTER + r * Math.sin(rad),
  };
};

/** Convenience wrapper that derives maxSat from the active colour space. */
export const getPositionForSpace = (
  h: number,
  s: number,
  space: ColorSpace,
): { x: number; y: number } => getPosition(h, s, maxSatForSpace(space));