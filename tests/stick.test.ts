import { describe, expect, it } from 'vitest';
import { stickVector } from '../src/helpers/stick';

describe('touch stick', () => {
  it('ignores a resting thumb', () => {
    expect(stickVector(5, -5, 56, 0.18)).toEqual({ x: 0, y: 0 });
    expect(stickVector(0, 0, 56, 0.18)).toEqual({ x: 0, y: 0 });
  });

  it('points forward when pushed up the screen, and never passes full speed', () => {
    expect(stickVector(0, -56, 56, 0.18).y).toBeCloseTo(1);
    const far = stickVector(300, 400, 56, 0.18);
    expect(Math.hypot(far.x, far.y)).toBeCloseTo(1);
    expect(far.y).toBeLessThan(0);
  });

  it('rises smoothly from the edge of the dead zone', () => {
    expect(stickVector(56 * 0.2, 0, 56, 0.18).x).toBeLessThan(0.05);
    expect(stickVector(56 * 0.6, 0, 56, 0.18).x).toBeCloseTo(0.512, 2);
  });
});
