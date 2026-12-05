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

/**
 * Invertible map between a square plane (u,v in [-1,1], v up) and the unit disk
 * (x,y, y down). The square's boundary maps to the circle, so the four square
 * corners land on the circle at 45/135/225/315 degrees. This lets a round dial
 * carry a full square coordinate plane: every (lightness, contrast) extreme is
 * reachable at a corner instead of being clamped away by the circular edge.
 */
export const squareToDisk = (u: number, v: number): { x: number; y: number } => {
  const m = Math.max(Math.abs(u), Math.abs(v));
  if (m === 0) return { x: 0, y: 0 };
  const bx = u / m;
  const by = v / m;
  const len = Math.hypot(bx, by) || 1;
  return { x: (bx / len) * m, y: -(by / len) * m };
};

export const diskToSquare = (x: number, y: number): { u: number; v: number } => {
  const r = Math.hypot(x, y);
  if (r === 0) return { u: 0, v: 0 };
  const bx = x / r;
  const by = -y / r;
  const t = 1 / Math.max(Math.abs(bx), Math.abs(by));
  return { u: bx * t * r, v: by * t * r };
};