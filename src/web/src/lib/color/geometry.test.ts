import { describe, expect, it } from 'vitest';
import { diskToSquare, squareToDisk } from './geometry';

const close = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

describe('square <-> disk mapping', () => {
  it('maps the four square corners onto the circle at 45-degree points', () => {
    const corners = [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ];
    for (const [u, v] of corners) {
      const { x, y } = squareToDisk(u, v);
      expect(close(Math.hypot(x, y), 1)).toBe(true);
      // Corner (u=1,v=1) -> top-right (x>0, y<0 because screen y is down).
      expect(close(Math.abs(x), Math.SQRT1_2)).toBe(true);
      expect(close(Math.abs(y), Math.SQRT1_2)).toBe(true);
    }
  });

  it('round-trips the full square plane, including all extremes', () => {
    const samples = [];
    for (let u = -1; u <= 1; u += 0.25) {
      for (let v = -1; v <= 1; v += 0.25) {
        samples.push([u, v]);
      }
    }
    // Explicit extremes.
    samples.push([1, 1], [1, -1], [-1, 1], [-1, -1], [0, 0], [1, 0], [0, 1]);

    for (const [u, v] of samples) {
      const { x, y } = squareToDisk(u, v);
      const back = diskToSquare(x, y);
      expect(close(back.u, u)).toBe(true);
      expect(close(back.v, v)).toBe(true);
    }
  });

  it('keeps the centre fixed', () => {
    expect(squareToDisk(0, 0)).toEqual({ x: 0, y: 0 });
    expect(diskToSquare(0, 0)).toEqual({ u: 0, v: 0 });
  });
});