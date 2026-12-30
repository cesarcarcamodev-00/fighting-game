import { describe, expect, it } from 'vitest';
import { emptyIntent } from '../src/helpers/intent';
import { swipeOf } from '../src/helpers/swipe';
import type { Intent } from '../src/sim/types';
import { World } from '../src/sim/world';

describe('swipes on the dash button', () => {
  it('ignores a resting thumb', () => expect(swipeOf(5, -12, null)).toBe(null));
  it('reads up and down', () => {
    expect(swipeOf(6, -34, null)).toBe('up');
    expect(swipeOf(-6, 34, null)).toBe('down');
  });
  it('leaves slides toward Light and Heavy alone', () => {
    // Offsets of the two buttons from Dash in the layout, part-way and all the way.
    for (const share of [0.3, 0.6, 1]) {
      expect(swipeOf(-102 * share, 40 * share, null)).toBe(null);
      expect(swipeOf(-84 * share, -64 * share, null)).toBe(null);
    }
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
  const jump = (hop: boolean) => (i: number) => ({ jumpPressed: i === 5, hop: hop && i === 5, rise: i >= 5 });

  it('jumps straight up with the stick at rest', () => {
    const before = play(5, 0, {}, () => ({})).pos.z;
    const me = play(20, 0, {}, jump(true));
    expect(me.pos.y).toBeGreaterThan(2);
    expect(me.pos.z - before).toBeLessThan(1.2);
  });
  it('still leaps along a held direction, and with the keyboard', () => {
    const before = play(5, 0, {}, () => ({})).pos.z;
    expect(play(20, 0, { moveZ: 1 }, jump(true)).pos.z - before).toBeGreaterThan(3);
    expect(play(20, 0, {}, jump(false)).pos.z - before).toBeGreaterThan(3);
  });
  it('jumps, then flies, even when touch and swipe share a frame', () => {
    const swipe = (i: number) => {
      const up = i === 0 || i === 20;
      return { dashPressed: up, jumpPressed: up, hop: up, rise: true };
    };
    expect(play(10, 0, {}, swipe)).toMatchObject({ state: 'idle', grounded: false, flying: false });
    expect(play(30, 0, {}, swipe)).toMatchObject({ state: 'idle', flying: true });
  });
  it('dives out of an air dash, but not on the ground', () => {
    const flick = (i: number) => ({ divePressed: i === 5, descend: i >= 5 });
    expect(play(9, 20, { moveZ: 1 }, flick).state).toBe('dive');
    expect(play(9, 0, { moveZ: 1 }, flick).state).toBe('dash');
    // On a slow phone the touch and the flick can arrive together.
    expect(play(9, 20, { moveZ: 1 }, (i) => ({ divePressed: i === 0, descend: true })).state).toBe('dive');
  });
});
