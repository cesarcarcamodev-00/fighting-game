import { describe, expect, it } from 'vitest';
import { emptyIntent } from '../src/helpers/intent';
import { swipeOf } from '../src/helpers/swipe';
import type { Intent } from '../src/sim/types';
import { World } from '../src/sim/world';

describe('swipes on a button', () => {
  it('ignores a resting thumb', () => expect(swipeOf(5, -12, null)).toBe(null));
  it('reads up and down', () => {
    expect(swipeOf(6, -34, null)).toBe('up');
    expect(swipeOf(-6, 34, null)).toBe('down');
  });
  it('leaves sideways drift alone', () => {
    expect(swipeOf(-60, 34, null)).toBe(null);
    expect(swipeOf(60, -34, null)).toBe(null);
  });
  it('holds until the thumb comes back', () => {
    expect(swipeOf(30, -20, 'up')).toBe('up');
    expect(swipeOf(0, -8, 'up')).toBe(null);
  });
});

describe('what a swipe does to a dash', () => {
  const play = (frames: number, height: number, held: Partial<Intent>, at: (i: number) => Partial<Intent>) => {
    const world = new World();
    const [me] = world.fighters;
    me.pos.set(0, height, -20);
    me.grounded = height === 0;
    me.flying = height > 0;
    for (let i = 0; i < frames; i++) world.step([{ ...emptyIntent(), ...held, dashPressed: i === 0, ...at(i) }, emptyIntent()]);
    return me;
  };
  it('keeps the direction of a flick that ends before the dash can start', () => {
    // Pressed sideways during the recovery of a landed jab, thumb already lifted when it comes out.
    const world = new World();
    const [me, foe] = world.fighters;
    me.pos.set(0, 0, -0.8);
    foe.pos.set(0, 0, 0.8);
    let flicked = false;
    for (let i = 0; i < 40 && me.state !== 'dash'; i++) {
      const flick: boolean = world.hitstop > 0 && !flicked;
      flicked ||= flick;
      world.step([{ ...emptyIntent(), lightPressed: i === 0, dashPressed: flick, moveX: flick ? 1 : 0 }, emptyIntent()]);
    }
    expect(me.state).toBe('dash');
    expect(me.dashDir.x).toBeGreaterThan(0.95);
  });
  it('dives out of an air dash, but not on the ground', () => {
    const flick = (i: number) => ({ divePressed: i === 5, descend: i >= 5 });
    expect(play(9, 20, { moveZ: 1 }, flick).state).toBe('dive');
    expect(play(9, 0, { moveZ: 1 }, flick).state).toBe('dash');
    // On a slow phone the touch and the flick can arrive together.
    expect(play(9, 20, { moveZ: 1 }, (i) => ({ divePressed: i === 0, descend: true })).state).toBe('dive');
  });
});
